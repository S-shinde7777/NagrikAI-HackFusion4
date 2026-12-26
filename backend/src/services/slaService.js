
const Grievance = require("../models/Grievance");
const SLAAlert = require("../models/SLAAlert");
const { createAuditLog } = require("./auditService");

const ACTIVE_GRIEVANCE_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "REOPENED",
];

// Calculate the SLA deadline.
// Existing callers depend on this return structure.
const calculateSLA = (submissionDate, slaDays) => {
  if (
    !submissionDate ||
    !Number.isFinite(Number(slaDays)) ||
    Number(slaDays) < 0
  ) {
    throw new Error("Valid submission date and SLA days are required.");
  }

  const submittedAt = new Date(submissionDate);

  if (Number.isNaN(submittedAt.getTime())) {
    throw new Error("Invalid submission date.");
  }

  const deadline = new Date(submittedAt);
  deadline.setDate(deadline.getDate() + Number(slaDays));

  return {
    submitted_at: submittedAt,
    sla_days: Number(slaDays),
    sla_deadline: deadline,
  };
};

// Determine SLA status.
const getSLAStatus = (slaDeadline, currentDate = new Date()) => {
  if (!slaDeadline) {
    return "NOT_AVAILABLE";
  }

  const deadline = new Date(slaDeadline);
  const now = new Date(currentDate);

  if (
    Number.isNaN(deadline.getTime()) ||
    Number.isNaN(now.getTime())
  ) {
    throw new Error("Invalid SLA deadline or current date.");
  }

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (now.getTime() > deadline.getTime()) {
    return "OVERDUE";
  }

  if (
    deadline.getTime() >= startOfToday.getTime() &&
    deadline.getTime() <= endOfToday.getTime()
  ) {
    return "DUE_TODAY";
  }

  const remainingDays = Math.ceil(
    (deadline.getTime() - now.getTime()) /
      (1000 * 60 * 60 * 24)
  );

  if (remainingDays <= 2) {
    return "DUE_SOON";
  }

  return "WITHIN_SLA";
};

// Calculate remaining SLA information.
const getSLADetails = (slaDeadline, currentDate = new Date()) => {
  const status = getSLAStatus(slaDeadline, currentDate);

  if (status === "NOT_AVAILABLE") {
    return {
      status,
      remaining_days: null,
      overdue_days: 0,
    };
  }

  const deadline = new Date(slaDeadline);
  const now = new Date(currentDate);

  const difference = deadline.getTime() - now.getTime();

  return {
    status,
    remaining_days:
      difference > 0
        ? Math.ceil(difference / (1000 * 60 * 60 * 24))
        : 0,
    overdue_days:
      difference < 0
        ? Math.ceil(Math.abs(difference) / (1000 * 60 * 60 * 24))
        : 0,
  };
};

// Build the active grievance query.
const buildActiveGrievanceQuery = (departmentId = null) => {
  const query = {
    citizen_confirmed: true,
    status: {
      $in: ACTIVE_GRIEVANCE_STATUSES,
    },
  };

  if (departmentId) {
    query.$or = [
      { department_id: departmentId },
      { assigned_department_id: departmentId },
    ];
  }

  return query;
};

// Fetch active grievances.
const fetchActiveGrievances = async (departmentId = null) => {
  return Grievance.find(
    buildActiveGrievanceQuery(departmentId)
  )
    .select(
      "_id grievance_id category_id department_id assigned_department_id priority status sla_days sla_deadline createdAt"
    )
    .sort({ sla_deadline: 1 })
    .lean();
};

// Convert a grievance into an SLA alert response.
const buildAlertData = (grievance, currentDate) => {
  return {
    grievance_id: grievance.grievance_id,
    category_id: grievance.category_id,
    department_id:
      grievance.assigned_department_id ||
      grievance.department_id,
    priority: grievance.priority,
    grievance_status: grievance.status,
    sla_days: grievance.sla_days,
    sla_deadline: grievance.sla_deadline,
    ...getSLADetails(
      grievance.sla_deadline,
      currentDate
    ),
  };
};

// Monitor active grievances.
// This function calculates SLA status without modifying records.
const monitorSLA = async ({
  departmentId = null,
  currentDate = new Date(),
} = {}) => {
  const grievances = await fetchActiveGrievances(departmentId);

  const alerts = grievances.map((grievance) =>
    buildAlertData(grievance, currentDate)
  );

  const summary = {
    total: alerts.length,
    overdue: 0,
    due_today: 0,
    due_soon: 0,
    within_sla: 0,
    not_available: 0,
  };

  alerts.forEach((alert) => {
    switch (alert.status) {
      case "OVERDUE":
        summary.overdue++;
        break;

      case "DUE_TODAY":
        summary.due_today++;
        break;

      case "DUE_SOON":
        summary.due_soon++;
        break;

      case "WITHIN_SLA":
        summary.within_sla++;
        break;

      default:
        summary.not_available++;
    }
  });

  return {
    generated_at: new Date(currentDate),
    summary,
    alerts,
  };
};

// Convert SLA status into persistent alert type.
const getPersistentAlertType = (status) => {
  if (
    status === "DUE_SOON" ||
    status === "DUE_TODAY" ||
    status === "OVERDUE"
  ) {
    return status;
  }

  return null;
};

// Create an audit entry for an SLA alert.
const auditSLAAlert = async ({
  action,
  alert,
  decisionSummary,
  metadata = {},
}) => {
  await createAuditLog({
    actor_type: "SYSTEM",
    action,
    entity_type: "SYSTEM",
    entity_id: alert._id.toString(),
    decision_summary: decisionSummary,
    metadata: {
      alert_type: alert.alert_type,
      grievance_id: alert.grievance_id.toString(),
      department_id: alert.department_id,
      ...metadata,
    },
  });
};

// Synchronize persistent SLA alerts.
// Existing acknowledged/resolved alerts are never reactivated.
const syncPersistentSLAAlerts = async ({
  departmentId = null,
  currentDate = new Date(),
} = {}) => {
  const now = new Date(currentDate);

  if (Number.isNaN(now.getTime())) {
    throw new Error("Invalid monitoring date.");
  }

  const grievances = await fetchActiveGrievances(departmentId);

  const desiredAlerts = [];

  for (const grievance of grievances) {
    const details = getSLADetails(
      grievance.sla_deadline,
      now
    );

    const alertType = getPersistentAlertType(
      details.status
    );

    if (!alertType || !grievance.sla_deadline) {
      continue;
    }

    const alertDepartment =
      grievance.assigned_department_id ||
      grievance.department_id;

    if (!alertDepartment) {
      continue;
    }

    desiredAlerts.push({
      grievance_id: grievance._id,
      department_id: alertDepartment,
      alert_type: alertType,
      sla_deadline: new Date(grievance.sla_deadline),
    });
  }

  // Identify the currently valid alert combinations.
  const desiredKeys = new Set(
    desiredAlerts.map((item) =>
      [
        item.grievance_id.toString(),
        item.alert_type,
        item.sla_deadline.getTime(),
      ].join(":")
    )
  );

  const scopeQuery = {
    status: "ACTIVE",
  };

  if (departmentId) {
    scopeQuery.department_id = departmentId;
  }

  // Expire obsolete ACTIVE alerts while preserving history.
  const existingActiveAlerts = await SLAAlert.find(
    scopeQuery
  );

  let expiredCount = 0;

  for (const existingAlert of existingActiveAlerts) {
    const key = [
      existingAlert.grievance_id.toString(),
      existingAlert.alert_type,
      new Date(existingAlert.sla_deadline).getTime(),
    ].join(":");

    if (!desiredKeys.has(key)) {
      existingAlert.status = "EXPIRED";
      await existingAlert.save();

      await auditSLAAlert({
        action: "SLA_ALERT_EXPIRED",
        alert: existingAlert,
        decisionSummary:
          "An active SLA alert became obsolete during monitoring.",
      });

      expiredCount++;
    }
  }

  let createdCount = 0;
  let refreshedCount = 0;
  let preservedCount = 0;

  // Create new alerts or refresh existing ACTIVE alerts.
  for (const desired of desiredAlerts) {
    let existingAlert = await SLAAlert.findOne({
      grievance_id: desired.grievance_id,
      alert_type: desired.alert_type,
      sla_deadline: desired.sla_deadline,
    });

    if (existingAlert) {
      if (existingAlert.status === "ACTIVE") {
        existingAlert.last_detected_at = now;
        await existingAlert.save();
        refreshedCount++;
      } else {
        // Do not reactivate acknowledged, resolved or expired history.
        preservedCount++;
      }

      continue;
    }

    try {
      const newAlert = await SLAAlert.create({
        ...desired,
        status: "ACTIVE",
        last_detected_at: now,
      });

      await auditSLAAlert({
        action: "SLA_ALERT_CREATED",
        alert: newAlert,
        decisionSummary:
          "A persistent SLA alert was created by SLA monitoring.",
      });

      createdCount++;
    } catch (error) {
      // Handle concurrent monitoring attempts safely.
      if (error.code === 11000) {
        const duplicateAlert = await SLAAlert.findOne({
          grievance_id: desired.grievance_id,
          alert_type: desired.alert_type,
          sla_deadline: desired.sla_deadline,
        });

        if (duplicateAlert) {
          preservedCount++;
          continue;
        }
      }

      throw error;
    }
  }

  return {
    generated_at: now,
    summary: {
      active_grievances: grievances.length,
      detected_alerts: desiredAlerts.length,
      created: createdCount,
      refreshed: refreshedCount,
      expired: expiredCount,
      preserved_history: preservedCount,
    },
  };
};

module.exports = {
  calculateSLA,
  getSLAStatus,
  getSLADetails,
  monitorSLA,
  syncPersistentSLAAlerts,
};
