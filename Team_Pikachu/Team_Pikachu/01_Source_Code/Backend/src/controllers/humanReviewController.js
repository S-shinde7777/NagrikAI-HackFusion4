const mongoose = require("mongoose");
const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const User = require("../models/User");
const Category = require("../models/Category");
const Department = require("../models/Department");
const { createAuditLog } = require("../services/auditService");
const { generateWorkOrderId } = require("../services/idGenerator");
const { calculateSLA } = require("../services/slaService");

// GET /api/admin/human-reviews — paginated list of UNDER_REVIEW grievances
const listHumanReviews = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const search = String(req.query.search || "").trim();
    const sensitiveOnly = req.query.sensitive === "true";
    const departmentFilter = String(req.query.department_id || "").trim();

    const filter = {
      status: "UNDER_REVIEW",
    };

    if (sensitiveOnly) {
      filter.sensitive = true;
    }

    if (departmentFilter) {
      filter.$or = [
        { assigned_department_id: departmentFilter },
        { department_id: departmentFilter },
      ];
    }

    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const searchOr = [
        { grievance_id: rx },
        { complaint_text: rx },
        { category_id: rx },
        { human_review_reason: rx },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
        delete filter.$or;
      } else {
        filter.$or = searchOr;
      }
    }

    const [items, total] = await Promise.all([
      Grievance.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Grievance.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      reviews: items,
    });
  } catch (error) {
    console.error("Failed to list human reviews:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to load human review queue.",
    });
  }
};

// PATCH /api/admin/human-reviews/:grievanceId — approve routing/assign or reject
const decideHumanReview = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { grievanceId } = req.params;
    const {
      decision, // "APPROVE_ROUTING" | "REJECT"
      category_id = null,
      department_id = null,
      officer_id = null,
      reason = "",
    } = req.body || {};

    if (!["APPROVE_ROUTING", "REJECT"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Decision must be APPROVE_ROUTING or REJECT.",
      });
    }

    const cleanReason = String(reason || "").trim();
    if (decision === "REJECT" && cleanReason.length < 5) {
      return res.status(400).json({
        success: false,
        message: "A valid rejection reason (at least 5 characters) is mandatory.",
      });
    }

    const adminId = req.user.id.toString();
    let resultPayload = null;

    await session.withTransaction(async () => {
      const grievance = await Grievance.findOne({ grievance_id: grievanceId }).session(session);
      if (!grievance) {
        const err = new Error("Grievance not found.");
        err.statusCode = 404;
        throw err;
      }

      if (grievance.status !== "UNDER_REVIEW") {
        const err = new Error(`Grievance is in status ${grievance.status} and cannot be reviewed here.`);
        err.statusCode = 409;
        throw err;
      }

      if (decision === "REJECT") {
        grievance.status = "REJECTED";
        grievance.resolution_review_note = cleanReason;
        await grievance.save({ session });

        await createAuditLog({
          actor_type: "ADMIN",
          actor_id: adminId,
          action: "HUMAN_REVIEW_REJECTED",
          entity_type: "GRIEVANCE",
          entity_id: grievance.grievance_id,
          decision_summary: `Admin rejected grievance during human review: ${cleanReason}`,
          action_status: "SUCCESS",
          metadata: { reason: cleanReason },
          session,
        });

        resultPayload = {
          grievance_id: grievance.grievance_id,
          status: grievance.status,
          decision,
          work_order_id: null,
        };
        return;
      }

      // APPROVE_ROUTING flow
      if (grievance.citizen_confirmed !== true) {
        const err = new Error("Citizen confirmation is required before routing or creating a WorkOrder.");
        err.statusCode = 409;
        throw err;
      }

      const targetCategoryId = category_id ? String(category_id).trim() : grievance.category_id;
      const category = targetCategoryId
        ? await Category.findOne({ category_id: targetCategoryId }).session(session)
        : null;

      if (!category) {
        const err = new Error("A valid category_id is required to approve routing.");
        err.statusCode = 400;
        throw err;
      }

      const targetDeptId = department_id
        ? String(department_id).trim()
        : category.responsible_department_id;

      const department = await Department.findOne({ department_id: targetDeptId }).session(session);
      if (!department) {
        const err = new Error("Selected department was not found.");
        err.statusCode = 404;
        throw err;
      }

      // Optional officer validation
      let assignedOfficerId = null;
      if (officer_id) {
        const officer = await User.findOne({
          _id: officer_id,
          role: "OFFICER",
          department_id: department.department_id,
          is_active: true,
        }).session(session);

        if (!officer) {
          const err = new Error("Selected officer must be an active OFFICER in the chosen department.");
          err.statusCode = 400;
          throw err;
        }
        assignedOfficerId = officer._id.toString();
      }

      // Prevent duplicate WorkOrder creation
      const existingWorkOrder = await WorkOrder.findOne({
        grievance_id: grievance.grievance_id,
      }).session(session);

      if (existingWorkOrder) {
        const err = new Error(`A WorkOrder already exists for this grievance: ${existingWorkOrder.work_order_id}`);
        err.statusCode = 409;
        throw err;
      }

      const sla = calculateSLA(grievance.createdAt || new Date(), category.sla_days);

      const [workOrder] = await WorkOrder.create(
        [
          {
            work_order_id: generateWorkOrderId(),
            grievance_id: grievance.grievance_id,
            department_id: department.department_id,
            department_name: department.department_name,
            assigned_officer: assignedOfficerId,
            task_description: `Admin-reviewed grievance: ${category.category} - ${category.subcategory}.`,
            priority: grievance.priority || "MEDIUM",
            status: assignedOfficerId ? "ACCEPTED" : "CREATED",
            due_date: sla.sla_deadline,
            is_mock: true,
          },
        ],
        { session }
      );

      grievance.category_id = category.category_id;
      grievance.subcategory = category.subcategory;
      grievance.department_id = department.department_id;
      grievance.assigned_department_id = department.department_id;
      grievance.assigned_officer = assignedOfficerId;
      grievance.sla_days = sla.sla_days;
      grievance.sla_deadline = sla.sla_deadline;
      // Preserve sensitive/identity_hiding flags; only clear review gate for approved routing
      grievance.human_review_required = false;
      grievance.status = "ASSIGNED";
      await grievance.save({ session });

      await createAuditLog({
        actor_type: "ADMIN",
        actor_id: adminId,
        action: "HUMAN_REVIEW_APPROVED_ROUTING",
        entity_type: "GRIEVANCE",
        entity_id: grievance.grievance_id,
        decision_summary: `Admin approved routing to ${department.department_id} and created mock WorkOrder ${workOrder.work_order_id}.`,
        action_status: "SUCCESS",
        metadata: {
          work_order_id: workOrder.work_order_id,
          category_id: category.category_id,
          department_id: department.department_id,
          assigned_officer: assignedOfficerId,
          sensitive: grievance.sensitive === true,
          note: cleanReason || null,
          is_mock: true,
        },
        session,
      });

      resultPayload = {
        grievance_id: grievance.grievance_id,
        status: grievance.status,
        decision,
        work_order_id: workOrder.work_order_id,
        department_id: department.department_id,
        department_name: department.department_name,
        assigned_officer: assignedOfficerId,
        sla_deadline: sla.sla_deadline,
        is_mock: true,
      };
    });

    return res.status(200).json({
      success: true,
      message:
        decision === "REJECT"
          ? "Grievance rejected and recorded in audit logs."
          : "Routing approved and mock WorkOrder created successfully.",
      data: resultPayload,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    console.error("Human review decision failed:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to process human review decision.",
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  listHumanReviews,
  decideHumanReview,
};
