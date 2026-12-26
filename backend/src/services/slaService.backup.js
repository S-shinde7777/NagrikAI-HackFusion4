
const Grievance = require("../models/Grievance");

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

// Monitor active, citizen-confirmed grievances.
// This function does not modify grievance records.
const monitorSLA = async ({
  departmentId = null,
  currentDate = new Date(),
} = {}) => {
  const query = {
    citizen_confirmed: true,
    status: {
      $in: ["SUBMITTED", "UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "REOPENED"],
    },
  };

  if (departmentId) {
    query.$or = [
      { department_id: departmentId },
      { assigned_department_id: departmentId },
    ];
  }

  const grievances = await Grievance.find(query)
    .select(
      "grievance_id category_id department_id assigned_department_id priority status sla_days sla_deadline createdAt"
    )
    .sort({ sla_deadline: 1 })
    .lean();

  const alerts = grievances.map((grievance) => ({
    grievance_id: grievance.grievance_id,
    category_id: grievance.category_id,
    department_id:
      grievance.assigned_department_id || grievance.department_id,
    priority: grievance.priority,
    grievance_status: grievance.status,
    sla_days: grievance.sla_days,
    sla_deadline: grievance.sla_deadline,
    ...getSLADetails(grievance.sla_deadline, currentDate),
  }));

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

module.exports = {
  calculateSLA,
  getSLAStatus,
  getSLADetails,
  monitorSLA,
};
