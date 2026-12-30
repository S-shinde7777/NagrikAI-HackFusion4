const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const TRACKING_ACTIONS = [
  "CITIZEN_CONFIRMED_GRIEVANCE",
  "MOCK_WORK_ORDER_CREATED",
  "WORK_ORDER_ACCEPTED",
  "WORK_ORDER_STARTED",
  "RESOLUTION_SUBMITTED_FOR_REVIEW",
  "RESOLUTION_APPROVED",
  "RESOLUTION_REJECTED",
];

const EVENT_LABELS = {
  CITIZEN_CONFIRMED_GRIEVANCE: "Grievance submitted successfully",
  MOCK_WORK_ORDER_CREATED: "Department work order created",
  WORK_ORDER_ACCEPTED: "Work order accepted by department",
  WORK_ORDER_STARTED: "Work on grievance started",
  RESOLUTION_SUBMITTED_FOR_REVIEW: "Resolution submitted for review",
  RESOLUTION_APPROVED: "Resolution approved",
  RESOLUTION_REJECTED: "Resolution requires further action",
};

const trackGrievance = async (req, res) => {
  try {
    const { grievance_id } = req.params;

    if (!grievance_id || typeof grievance_id !== "string") {
      return res.status(400).json({
        success: false,
        message: "Valid grievance ID is required.",
      });
    }

    // 1. Find the grievance using its public tracking ID.
    const grievance = await Grievance.findOne({
      grievance_id,
      citizen_confirmed: true,
    }).select(
      "grievance_id status category_id subcategory priority department_id assigned_department_id sla_days sla_deadline resolution_status createdAt updatedAt"
    );

    if (!grievance) {
      return res.status(404).json({
        success: false,
        message: "Confirmed grievance not found.",
      });
    }

    // 2. Find work orders associated with this grievance.
    const workOrders = await WorkOrder.find({
      grievance_id: grievance.grievance_id,
    })
      .select(
        "work_order_id department_name priority status due_date createdAt updatedAt is_mock"
      )
      .sort({ createdAt: 1 })
      .lean();

    const workOrderIds = workOrders.map(
      (workOrder) => workOrder.work_order_id
    );

    // 3. Fetch only approved public-facing lifecycle events.
    const auditQuery = [
      {
        entity_type: "GRIEVANCE",
        entity_id: grievance.grievance_id,
      },
    ];

    if (workOrderIds.length > 0) {
      auditQuery.push({
        entity_type: "WORK_ORDER",
        entity_id: { $in: workOrderIds },
      });
    }

    const auditLogs = await AuditLog.find({
      $or: auditQuery,
      action: { $in: TRACKING_ACTIONS },
    })
      .select("action createdAt")
      .sort({ createdAt: 1 })
      .lean();

    // 4. Build a safe public timeline.
    const timeline = auditLogs.map((log) => ({
      event: log.action,
      title: EVENT_LABELS[log.action],
      timestamp: log.createdAt,
    }));

    // 5. Return public tracking information.
    return res.status(200).json({
      success: true,
      message: "Grievance tracking information retrieved successfully.",

      tracking: {
        grievance_id: grievance.grievance_id,
        status: grievance.status,
        category: grievance.category_id,
        subcategory: grievance.subcategory,
        priority: grievance.priority,
        department_id:
          grievance.assigned_department_id || grievance.department_id,
        sla: {
          days: grievance.sla_days,
          deadline: grievance.sla_deadline,
        },
        resolution_status: grievance.resolution_status,
        created_at: grievance.createdAt,
        last_updated_at: grievance.updatedAt,
      },

      work_orders: workOrders.map((workOrder) => ({
        work_order_id: workOrder.work_order_id,
        department: workOrder.department_name,
        priority: workOrder.priority,
        status: workOrder.status,
        due_date: workOrder.due_date,
        created_at: workOrder.createdAt,
        updated_at: workOrder.updatedAt,
        is_mock: workOrder.is_mock,
      })),

      timeline,
    });
  } catch (error) {
    console.error("Grievance tracking error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve grievance tracking information.",
    });
  }
};

module.exports = {
  trackGrievance,
};