
const mongoose = require("mongoose");
const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const DepartmentTask = require("../models/DepartmentTask");
const { createAuditLog } = require("../services/auditService");

// Get pending resolution proposals for Admin or department Officer.
const getPendingResolutions = async (req, res) => {
  try {
    const filter = {
      resolution_status: "PENDING_REVIEW",
      status: "IN_PROGRESS",
    };

    // Officers can only review their own department's grievances.
    if (req.user.role === "OFFICER") {
      if (!req.user.department_id) {
        return res.status(403).json({
          success: false,
          message: "Officer department is not configured.",
        });
      }

      filter.assigned_department_id = req.user.department_id;
    }

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const [grievances, total] = await Promise.all([
      Grievance.find(filter)
        .select(
          "grievance_id ai_summary category_id subcategory priority assigned_department_id resolution_text resolution_submitted_by resolution_submitted_at resolution_status status"
        )
        .sort({ resolution_submitted_at: 1 })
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
        totalPages: Math.ceil(total / limit),
      },
      count: grievances.length,
      pending_resolutions: grievances,
    });
  } catch (error) {
    console.error("Pending resolution listing failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve pending resolutions.",
    });
  }
};


// Approve a submitted resolution.
const approveResolution = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const reviewerId = req.user.id.toString();
    const reviewerRole = req.user.role;
    const { grievanceId } = req.params;
    const { review_note } = req.body || {};

    if (
      review_note !== undefined &&
      (typeof review_note !== "string" || review_note.trim().length > 1000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Review note must be a string of at most 1000 characters.",
      });
    }

    let approvedGrievance = null;

    await session.withTransaction(async () => {
      const filter = {
        grievance_id: grievanceId,
        resolution_status: "PENDING_REVIEW",
        status: "IN_PROGRESS",
      };

      if (reviewerRole === "OFFICER") {
        if (!req.user.department_id) {
          const error = new Error("Officer department is not configured.");
          error.statusCode = 403;
          throw error;
        }

        filter.assigned_department_id = req.user.department_id;
      }

      const grievance = await Grievance.findOne(filter).session(session);

      if (!grievance) {
        const error = new Error(
          "Pending resolution not found or not accessible."
        );
        error.statusCode = 404;
        throw error;
      }

      // The submitting officer cannot review their own proposal.
      if (grievance.resolution_submitted_by === reviewerId) {
        const error = new Error(
          "You cannot review a resolution submitted by yourself."
        );
        error.statusCode = 403;
        throw error;
      }

      // Verify that the linked mock WorkOrder was completed.
      const completedWorkOrder = await WorkOrder.findOne({
        grievance_id: grievanceId,
        department_id: grievance.assigned_department_id,
        status: "COMPLETED",
        is_mock: true,
      }).session(session);

      if (!completedWorkOrder) {
        const error = new Error(
          "Completed WorkOrder not found for this resolution."
        );
        error.statusCode = 409;
        throw error;
      }

      // EXT-03: Parent grievance cannot be resolved until all mandatory linked tasks are completed.
      const incompleteMandatoryTasks = await DepartmentTask.find({
        grievance_id: grievanceId,
        mandatory: true,
        status: { $ne: "COMPLETED" },
      }).session(session);

      if (incompleteMandatoryTasks.length > 0) {
        const pendingIds = incompleteMandatoryTasks.map((t) => t.task_id).join(", ");
        const error = new Error(
          `Cannot resolve grievance while mandatory linked tasks are incomplete: ${pendingIds}.`
        );
        error.statusCode = 409;
        throw error;
      }

      const now = new Date();

      const updatedGrievance = await Grievance.findOneAndUpdate(
        {
          _id: grievance._id,
          resolution_status: "PENDING_REVIEW",
          status: "IN_PROGRESS",
        },
        {
          $set: {
            resolution_status: "APPROVED",
            status: "RESOLVED",
            resolution_actor: reviewerId,
            resolved_at: now,
            resolution_reviewed_at: now,
            resolution_review_note: review_note
              ? review_note.trim()
              : null,
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedGrievance) {
        const error = new Error(
          "Resolution could not be approved. It may already have been reviewed."
        );
        error.statusCode = 409;
        throw error;
      }

      await createAuditLog({
        actor_type: reviewerRole === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
        actor_id: reviewerId,
        action: "RESOLUTION_APPROVED",
        entity_type: "GRIEVANCE",
        entity_id: grievanceId,
        decision_summary:
          "Human reviewer approved the submitted resolution. Grievance marked as resolved.",
        action_status: "SUCCESS",
        metadata: {
          department_id: grievance.assigned_department_id,
          resolution_submitted_by: grievance.resolution_submitted_by,
          reviewer_role: reviewerRole,
        },
        session,
      });

      approvedGrievance = {
        grievance_id: updatedGrievance.grievance_id,
        status: updatedGrievance.status,
        resolution_status: updatedGrievance.resolution_status,
        resolution_actor: updatedGrievance.resolution_actor,
        resolved_at: updatedGrievance.resolved_at,
        resolution_reviewed_at: updatedGrievance.resolution_reviewed_at,
        resolution_review_note: updatedGrievance.resolution_review_note,
      };
    });

    return res.status(200).json({
      success: true,
      message: "Resolution approved successfully.",
      grievance: approvedGrievance,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Resolution approval failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to approve resolution.",
    });
  } finally {
    await session.endSession();
  }
};


// Reject a submitted resolution and return WorkOrder for correction.
const rejectResolution = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const reviewerId = req.user.id.toString();
    const reviewerRole = req.user.role;
    const { grievanceId } = req.params;
    const { review_note } = req.body || {};

    if (
      typeof review_note !== "string" ||
      review_note.trim().length < 10 ||
      review_note.trim().length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Rejection reason must contain between 10 and 1000 characters.",
      });
    }

    let rejectedGrievance = null;

    await session.withTransaction(async () => {
      const filter = {
        grievance_id: grievanceId,
        resolution_status: "PENDING_REVIEW",
        status: "IN_PROGRESS",
      };

      if (reviewerRole === "OFFICER") {
        if (!req.user.department_id) {
          const error = new Error("Officer department is not configured.");
          error.statusCode = 403;
          throw error;
        }

        filter.assigned_department_id = req.user.department_id;
      }

      const grievance = await Grievance.findOne(filter).session(session);

      if (!grievance) {
        const error = new Error(
          "Pending resolution not found or not accessible."
        );
        error.statusCode = 404;
        throw error;
      }

      // Prevent the submitting officer from reviewing their own proposal.
      if (grievance.resolution_submitted_by === reviewerId) {
        const error = new Error(
          "You cannot review a resolution submitted by yourself."
        );
        error.statusCode = 403;
        throw error;
      }

      const completedWorkOrder = await WorkOrder.findOne({
        grievance_id: grievanceId,
        department_id: grievance.assigned_department_id,
        status: "COMPLETED",
        is_mock: true,
      }).session(session);

      if (!completedWorkOrder) {
        const error = new Error(
          "Completed WorkOrder not found for this resolution."
        );
        error.statusCode = 409;
        throw error;
      }

      const now = new Date();

      const updatedGrievance = await Grievance.findOneAndUpdate(
        {
          _id: grievance._id,
          resolution_status: "PENDING_REVIEW",
          status: "IN_PROGRESS",
        },
        {
          $set: {
            resolution_status: "REJECTED",
            status: "IN_PROGRESS",
            resolution_actor: null,
            resolved_at: null,
            resolution_reviewed_at: now,
            resolution_review_note: review_note.trim(),
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedGrievance) {
        const error = new Error(
          "Resolution could not be rejected. It may already have been reviewed."
        );
        error.statusCode = 409;
        throw error;
      }

      // Return WorkOrder to the officer for correction and resubmission.
      const reopenedWorkOrder = await WorkOrder.findOneAndUpdate(
        {
          _id: completedWorkOrder._id,
          status: "COMPLETED",
          is_mock: true,
        },
        {
          $set: {
            status: "IN_PROGRESS",
            completion_note: null,
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!reopenedWorkOrder) {
        const error = new Error(
          "WorkOrder could not be returned for correction."
        );
        error.statusCode = 409;
        throw error;
      }

      await createAuditLog({
        actor_type: reviewerRole === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
        actor_id: reviewerId,
        action: "RESOLUTION_REJECTED",
        entity_type: "GRIEVANCE",
        entity_id: grievanceId,
        decision_summary:
          "Human reviewer rejected the submitted resolution and returned the WorkOrder for correction.",
        action_status: "SUCCESS",
        metadata: {
          department_id: grievance.assigned_department_id,
          resolution_submitted_by: grievance.resolution_submitted_by,
          reviewer_role: reviewerRole,
          rejection_reason: review_note.trim(),
          work_order_id: completedWorkOrder.work_order_id,
        },
        session,
      });

      rejectedGrievance = {
        grievance_id: updatedGrievance.grievance_id,
        status: updatedGrievance.status,
        resolution_status: updatedGrievance.resolution_status,
        resolution_reviewed_at: updatedGrievance.resolution_reviewed_at,
        resolution_review_note: updatedGrievance.resolution_review_note,
        work_order_id: reopenedWorkOrder.work_order_id,
        work_order_status: reopenedWorkOrder.status,
      };
    });

    return res.status(200).json({
      success: true,
      message:
        "Resolution rejected. WorkOrder returned for correction.",
      grievance: rejectedGrievance,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Resolution rejection failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject resolution.",
    });
  } finally {
    await session.endSession();
  }
};


// Get completed/reviewed resolution history (APPROVED and REJECTED).
const getResolutionHistory = async (req, res) => {
  try {
    const filter = {
      resolution_status: { $in: ["APPROVED", "REJECTED"] },
    };

    if (req.user.role === "OFFICER") {
      if (!req.user.department_id) {
        return res.status(403).json({
          success: false,
          message: "Officer department is not configured.",
        });
      }
      filter.$or = [
        { assigned_department_id: req.user.department_id },
        { department_id: req.user.department_id },
      ];
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

    const [items, total] = await Promise.all([
      Grievance.find(filter)
        .select(
          "grievance_id ai_summary category_id subcategory priority assigned_department_id department_id resolution_text resolution_submitted_by resolution_submitted_at resolution_reviewed_at resolution_review_note resolution_actor resolved_at resolution_status status escalation_level"
        )
        .sort({ resolution_reviewed_at: -1, updatedAt: -1 })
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
      count: items.length,
      history: items,
    });
  } catch (error) {
    console.error("Resolution history listing failed:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve resolution history.",
    });
  }
};


module.exports = {
  getPendingResolutions,
  getResolutionHistory,
  approveResolution,
  rejectResolution,
};
