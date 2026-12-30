
const WorkOrder = require("../models/WorkOrder");
const Grievance = require("../models/Grievance");
const mongoose = require("mongoose");
const { createAuditLog } = require("../services/auditService");

// Get work orders belonging to the logged-in officer's department.
const getDepartmentWorkOrders = async (req, res) => {
  try {
    const departmentId = req.user.department_id;

    if (!departmentId) {
      return res.status(403).json({
        success: false,
        message: "Officer department is not configured.",
      });
    }

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 10
      )
    );

    const filter = {
      department_id: departmentId,
      is_mock: true,
    };

    const [workOrders, total] = await Promise.all([
      WorkOrder.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      WorkOrder.countDocuments(filter),
    ]);

    const grievanceIds = workOrders.map(
      (workOrder) => workOrder.grievance_id
    );

    const grievances = await Grievance.find({
      grievance_id: { $in: grievanceIds },
    })
      .select(
        "grievance_id ai_summary category_id subcategory priority status createdAt sla_deadline human_review_required assigned_department_id department_id resolution_status resolution_text resolution_submitted_by resolution_submitted_at resolution_reviewed_at resolution_review_note resolved_at resolution_actor escalation_level escalation_deadline human_intervention_required evidence_mode policy_version"
      )
      .lean();

    const grievanceMap = new Map(
      grievances
        .filter(
          (grievance) =>
            grievance.assigned_department_id === departmentId ||
            grievance.department_id === departmentId
        )
        .map((grievance) => [grievance.grievance_id, grievance])
    );

    const results = workOrders
      .filter((workOrder) =>
        grievanceMap.has(workOrder.grievance_id)
      )
      .map((workOrder) => {
        const linkedGrievance = grievanceMap.get(workOrder.grievance_id);
        return {
          work_order_id: workOrder.work_order_id,
          department_id: workOrder.department_id,
          department_name: workOrder.department_name,
          assigned_officer: workOrder.assigned_officer,
          task_description: workOrder.task_description,
          priority: workOrder.priority,
          status: workOrder.status,
          completion_note: workOrder.completion_note || null,
          due_date: workOrder.due_date,
          createdAt: workOrder.createdAt,
          updatedAt: workOrder.updatedAt,
          grievance_status: linkedGrievance?.status || null,
          resolution_status: linkedGrievance?.resolution_status || null,
          grievance: linkedGrievance,
        };
      });

    return res.status(200).json({
      success: true,
      department_id: departmentId,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      count: results.length,
      work_orders: results,
    });
  } catch (error) {
    console.error(
      "Officer work order listing failed:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve department work orders.",
    });
  }
};


const acceptWorkOrder = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const departmentId = req.user.department_id;
    const officerId = req.user.id.toString();
    const { workOrderId } = req.params;

    if (!departmentId) {
      return res.status(403).json({
        success: false,
        message: "Officer department is not configured.",
      });
    }

    let acceptedWorkOrder = null;

    await session.withTransaction(async () => {
      // Verify the WorkOrder belongs to this department.
      const workOrder = await WorkOrder.findOne({
        work_order_id: workOrderId,
        department_id: departmentId,
        is_mock: true,
      }).session(session);

      if (!workOrder) {
        const error = new Error("WorkOrder not found.");
        error.statusCode = 404;
        throw error;
      }

      // Verify the linked grievance is valid and assigned.
      const grievance = await Grievance.findOne({
        grievance_id: workOrder.grievance_id,
        assigned_department_id: departmentId,
        status: "ASSIGNED",
        human_review_required: false,
        sensitive: false,
        identity_hiding: false,
      }).session(session);

      if (!grievance) {
        const error = new Error(
          "Linked grievance is unavailable or requires review."
        );
        error.statusCode = 409;
        throw error;
      }

      // Atomic claim: only one officer can accept this WorkOrder.
      const updatedWorkOrder = await WorkOrder.findOneAndUpdate(
        {
          _id: workOrder._id,
          department_id: departmentId,
          assigned_officer: null,
          status: "CREATED",
          is_mock: true,
        },
        {
          $set: {
            assigned_officer: officerId,
            status: "ACCEPTED",
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedWorkOrder) {
        const error = new Error(
          "WorkOrder is already claimed or is no longer available."
        );
        error.statusCode = 409;
        throw error;
      }

      await createAuditLog({
        actor_type: "HUMAN_OFFICER",
        actor_id: officerId,
        action: "WORK_ORDER_ACCEPTED",
        entity_type: "WORK_ORDER",
        entity_id: workOrderId,
        decision_summary:
          "Officer accepted a department WorkOrder.",
        action_status: "SUCCESS",
        metadata: {
          department_id: departmentId,
          grievance_id: workOrder.grievance_id,
        },
        session,
      });

      acceptedWorkOrder = updatedWorkOrder;
    });

    return res.status(200).json({
      success: true,
      message: "WorkOrder accepted successfully.",
      work_order: {
        work_order_id: acceptedWorkOrder.work_order_id,
        grievance_id: acceptedWorkOrder.grievance_id,
        department_id: acceptedWorkOrder.department_id,
        assigned_officer: acceptedWorkOrder.assigned_officer,
        status: acceptedWorkOrder.status,
      },
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("WorkOrder acceptance failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to accept WorkOrder.",
    });
  } finally {
    await session.endSession();
  }
};


const startWorkOrder = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const departmentId = req.user.department_id;
    const officerId = req.user.id.toString();
    const { workOrderId } = req.params;

    if (!departmentId) {
      return res.status(403).json({
        success: false,
        message: "Officer department is not configured.",
      });
    }

    let startedWorkOrder = null;

    await session.withTransaction(async () => {
      const workOrder = await WorkOrder.findOne({
        work_order_id: workOrderId,
        department_id: departmentId,
        assigned_officer: officerId,
        status: "ACCEPTED",
        is_mock: true,
      }).session(session);

      if (!workOrder) {
        const error = new Error(
          "WorkOrder not found, not assigned to you, or not ready to start."
        );
        error.statusCode = 409;
        throw error;
      }

      const grievance = await Grievance.findOne({
        grievance_id: workOrder.grievance_id,
        assigned_department_id: departmentId,
        status: "ASSIGNED",
        human_review_required: false,
        sensitive: false,
        identity_hiding: false,
      }).session(session);

      if (!grievance) {
        const error = new Error(
          "Linked grievance is unavailable or requires review."
        );
        error.statusCode = 409;
        throw error;
      }

      // Conditional update prevents invalid status transitions.
      const updatedWorkOrder = await WorkOrder.findOneAndUpdate(
        {
          _id: workOrder._id,
          assigned_officer: officerId,
          department_id: departmentId,
          status: "ACCEPTED",
          is_mock: true,
        },
        {
          $set: {
            status: "IN_PROGRESS",
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedWorkOrder) {
        const error = new Error(
          "WorkOrder could not be started."
        );
        error.statusCode = 409;
        throw error;
      }

      const updatedGrievance = await Grievance.findOneAndUpdate(
        {
          _id: grievance._id,
          assigned_department_id: departmentId,
          status: "ASSIGNED",
          human_review_required: false,
          sensitive: false,
          identity_hiding: false,
        },
        {
          $set: {
            status: "IN_PROGRESS",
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
          "Grievance status could not be updated."
        );
        error.statusCode = 409;
        throw error;
      }

      await createAuditLog({
        actor_type: "HUMAN_OFFICER",
        actor_id: officerId,
        action: "WORK_ORDER_STARTED",
        entity_type: "WORK_ORDER",
        entity_id: workOrderId,
        decision_summary:
          "Assigned officer started the WorkOrder.",
        action_status: "SUCCESS",
        metadata: {
          department_id: departmentId,
          grievance_id: workOrder.grievance_id,
        },
        session,
      });

      startedWorkOrder = updatedWorkOrder;
    });

    return res.status(200).json({
      success: true,
      message: "WorkOrder started successfully.",
      work_order: {
        work_order_id: startedWorkOrder.work_order_id,
        grievance_id: startedWorkOrder.grievance_id,
        assigned_officer: startedWorkOrder.assigned_officer,
        status: startedWorkOrder.status,
      },
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("WorkOrder start failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to start WorkOrder.",
    });
  } finally {
    await session.endSession();
  }
};


const submitWorkOrderResolution = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const departmentId = req.user.department_id;
    const officerId = req.user.id.toString();
    const { workOrderId } = req.params;
    const { resolution_text } = req.body;

    if (!departmentId) {
      return res.status(403).json({
        success: false,
        message: "Officer department is not configured.",
      });
    }

    if (
      typeof resolution_text !== "string" ||
      resolution_text.trim().length < 10 ||
      resolution_text.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Resolution text must contain between 10 and 2000 characters.",
      });
    }

    let submittedResolution = null;

    await session.withTransaction(async () => {
      const workOrder = await WorkOrder.findOne({
        work_order_id: workOrderId,
        department_id: departmentId,
        assigned_officer: officerId,
        status: "IN_PROGRESS",
        is_mock: true,
      }).session(session);

      if (!workOrder) {
        const error = new Error(
          "WorkOrder not found, not assigned to you, or not in progress."
        );
        error.statusCode = 409;
        throw error;
      }

      const grievance = await Grievance.findOne({
        grievance_id: workOrder.grievance_id,
        assigned_department_id: departmentId,
        status: "IN_PROGRESS",
        human_review_required: false,
        sensitive: false,
        identity_hiding: false,
        resolution_status: { $in: ["NOT_SUBMITTED", "REJECTED"] }
      }).session(session);

      if (!grievance) {
        const error = new Error(
          "Grievance is unavailable or resolution has already been submitted."
        );
        error.statusCode = 409;
        throw error;
      }

      const now = new Date();
      const cleanResolution = resolution_text.trim();

      // Submit resolution for human review.
      const updatedGrievance =
        await Grievance.findOneAndUpdate(
          {
            _id: grievance._id,
            status: "IN_PROGRESS",
            resolution_status: { $in: ["NOT_SUBMITTED", "REJECTED"] },
            human_review_required: false,
            sensitive: false,
            identity_hiding: false,
          },
          {
            $set: {
              resolution_text: cleanResolution,
              resolution_status: "PENDING_REVIEW",
              resolution_submitted_by: officerId,
              resolution_submitted_at: now,
              resolution_reviewed_at: null,
              resolution_review_note: null,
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
          "Resolution could not be submitted."
        );
        error.statusCode = 409;
        throw error;
      }

      // Work performed; grievance is still awaiting approval.
      const updatedWorkOrder =
        await WorkOrder.findOneAndUpdate(
          {
            _id: workOrder._id,
            assigned_officer: officerId,
            status: "IN_PROGRESS",
            is_mock: true,
          },
          {
            $set: {
              status: "COMPLETED",
              completion_note: cleanResolution,
            },
          },
          {
            new: true,
            runValidators: true,
            session,
          }
        );

      if (!updatedWorkOrder) {
        const error = new Error(
          "WorkOrder completion could not be recorded."
        );
        error.statusCode = 409;
        throw error;
      }

      await createAuditLog({
        actor_type: "HUMAN_OFFICER",
        actor_id: officerId,
        action: "RESOLUTION_SUBMITTED_FOR_REVIEW",
        entity_type: "GRIEVANCE",
        entity_id: grievance.grievance_id,
        decision_summary:
          "Officer submitted a resolution proposal for human approval. Grievance remains unresolved pending review.",
        action_status: "SUCCESS",
        metadata: {
          work_order_id: workOrderId,
          department_id: departmentId,
          resolution_status: "PENDING_REVIEW",
        },
        session,
      });

      submittedResolution = {
        work_order_id: updatedWorkOrder.work_order_id,
        grievance_id: updatedGrievance.grievance_id,
        work_order_status: updatedWorkOrder.status,
        grievance_status: updatedGrievance.status,
        resolution_status: updatedGrievance.resolution_status,
        resolution_submitted_at:
          updatedGrievance.resolution_submitted_at,
      };
    });

    return res.status(200).json({
      success: true,
      message:
        "Resolution submitted successfully and is awaiting human review.",
      resolution: submittedResolution,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Resolution submission failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit resolution.",
    });
  } finally {
    await session.endSession();
  }
};


module.exports = {
  getDepartmentWorkOrders,
  acceptWorkOrder,
  startWorkOrder,
  submitWorkOrderResolution,
};