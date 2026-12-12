
const calculateSLA = (submissionDate, slaDays) => {
  if (!submissionDate || !Number.isFinite(Number(slaDays)) || Number(slaDays) < 0) {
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

  return now.getTime() > deadline.getTime()
    ? "OVERDUE"
    : "WITHIN_SLA";
};

module.exports = {
  calculateSLA,
  getSLAStatus,
};
