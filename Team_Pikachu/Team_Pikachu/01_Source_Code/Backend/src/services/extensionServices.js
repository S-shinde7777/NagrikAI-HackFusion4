// HackFusion 4.0 Extensions 03–07 Core Domain Services

// EXT-03: Department dependencies & hand-off loop detection
const evaluateTaskDependencies = (tasks = []) => {
  const completedIds = new Set(
    tasks.filter((t) => t.status === "COMPLETED").map((t) => t.task_id)
  );

  const ready = [];
  const blocked = [];

  for (const task of tasks) {
    if (task.status === "COMPLETED") continue;
    const deps = Array.isArray(task.depends_on) ? task.depends_on : [];
    const unmet = deps.filter((d) => !completedIds.has(d));
    if (unmet.length === 0) {
      ready.push({ ...task, blocked_by: [] });
    } else {
      blocked.push({ ...task, blocked_by: unmet });
    }
  }

  return {
    all_complete: tasks.length > 0 && tasks.every((t) => t.status === "COMPLETED"),
    ready_tasks: ready,
    blocked_tasks: blocked,
  };
};

const detectHandoffLoop = (transferHistory = [], proposedDepartmentId) => {
  if (!proposedDepartmentId || !Array.isArray(transferHistory) || transferHistory.length < 2) {
    return { loop_detected: false, alert_senior_officer: false };
  }

  // Detect A -> B -> A without meaningful progress
  const recent = transferHistory.slice(-2);
  const visitedDepts = transferHistory.map((h) => h.from_department_id).filter(Boolean);
  const returnedWithoutProgress =
    visitedDepts.includes(proposedDepartmentId) &&
    recent.every((h) => h.progress_made !== true);

  return {
    loop_detected: returnedWithoutProgress,
    alert_senior_officer: returnedWithoutProgress,
    reason: returnedWithoutProgress
      ? `Hand-off loop detected returning to ${proposedDepartmentId} without progress. Transfers paused; senior officer alerted.`
      : null,
  };
};

// EXT-04: Field verification & anti-spoofing (evidence metadata analysis)
const verifyFieldEvidence = ({ before = {}, after = {}, complaintLocation = null } = {}) => {
  const matched = [];
  const suspicious = [];
  const uncertain = [];

  if (before.sha256 && after.sha256) {
    if (before.sha256 === after.sha256) {
      suspicious.push("REUSED_PHOTO: After photo hash matches before photo hash.");
    } else {
      matched.push("Photo hashes are distinct.");
    }
  } else {
    uncertain.push("Missing photo hash for one or both images; request clearer evidence.");
  }

  if (!before.timestamp || !after.timestamp) {
    uncertain.push("Missing timestamp metadata. This does not prove cheating; request additional evidence.");
  } else if (new Date(after.timestamp).getTime() < new Date(before.timestamp).getTime()) {
    suspicious.push("After photo timestamp is earlier than before photo timestamp.");
  } else {
    matched.push("Photo timestamps follow chronological order.");
  }

  if (complaintLocation && after.location) {
    const locMatch = String(complaintLocation).trim().toLowerCase() === String(after.location).trim().toLowerCase();
    if (locMatch) {
      matched.push("After photo location matches complaint location.");
    } else {
      suspicious.push("Location mismatch between complaint and submitted repair photo.");
    }
  } else {
    uncertain.push("Location metadata incomplete.");
  }

  const requiresHumanReview = suspicious.length > 0 || uncertain.length > 0;
  return {
    matched,
    suspicious,
    uncertain,
    requires_human_review: requiresHumanReview,
    ai_alone_can_close: false,
    verdict: suspicious.length > 0 ? "SUSPICIOUS_NEEDS_REVIEW" : uncertain.length > 0 ? "UNCERTAIN_REQUEST_EVIDENCE" : "PLAUSIBLE_NEEDS_HUMAN_APPROVAL",
  };
};

// EXT-05: Silent citizen check (silence never counts as agreement)
const evaluateCitizenSilence = ({ clarification_required, last_prompt_at, priority, now = new Date(), reminderAfterHours = 24 }) => {
  if (!clarification_required || !last_prompt_at) {
    return { reminder_due: false, flag_urgent_human_attention: false, auto_close_allowed: false };
  }
  const elapsedHours = (new Date(now).getTime() - new Date(last_prompt_at).getTime()) / 3600000;
  const reminderDue = elapsedHours >= reminderAfterHours;
  return {
    reminder_due: reminderDue,
    elapsed_hours: Math.round(elapsedHours * 10) / 10,
    flag_urgent_human_attention: reminderDue && ["HIGH", "URGENT"].includes(String(priority || "").toUpperCase()),
    auto_close_allowed: false, // Silence NEVER counts as agreement
  };
};

// EXT-06: Recurring hotspots vs. duplicate reports of one incident
const classifyHotspotPattern = (cases = [], { duplicateWindowDays = 7, recurringMinSpanDays = 30 } = {}) => {
  if (!Array.isArray(cases) || cases.length < 2) {
    return { pattern: "SINGLE_INCIDENT", propose_preventive_inspection: false, cited_case_ids: cases.map((c) => c.grievance_id) };
  }

  const sorted = [...cases].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const first = new Date(sorted[0].createdAt).getTime();
  const last = new Date(sorted[sorted.length - 1].createdAt).getTime();
  const spanDays = Math.round((last - first) / 86400000);

  if (spanDays <= duplicateWindowDays) {
    return {
      pattern: "MULTIPLE_REPORTS_OF_ONE_INCIDENT",
      span_days: spanDays,
      propose_preventive_inspection: false,
      cited_case_ids: sorted.map((c) => c.grievance_id),
      explanation: `All ${sorted.length} reports occurred within ${spanDays} day(s), indicating multiple reports of a single incident rather than a recurring structural failure.`,
    };
  }

  if (spanDays >= recurringMinSpanDays) {
    return {
      pattern: "RECURRING_HOTSPOT",
      span_days: spanDays,
      propose_preventive_inspection: true,
      cited_case_ids: sorted.map((c) => c.grievance_id),
      uncertainty_note: "Correlation over time suggests a possible underlying root cause (e.g., damaged pipe/infrastructure); field inspection is required to confirm.",
      explanation: `${sorted.length} separate incidents occurred across ${spanDays} day(s) in the same locality.`,
    };
  }

  return {
    pattern: "MONITORING_REQUIRED",
    span_days: spanDays,
    propose_preventive_inspection: false,
    cited_case_ids: sorted.map((c) => c.grievance_id),
    explanation: `Incidents span ${spanDays} day(s); continue monitoring before confirming a recurring hotspot.`,
  };
};

// EXT-07: Single-trigger escalation chain with simulated clock support
const ESCALATION_LEVELS = ["DUTY_OFFICER", "SUPERVISOR", "SENIOR_OFFICER", "HUMAN_INTERVENTION"];

const computeNextEscalation = ({
  currentLevel = "DUTY_OFFICER",
  triggerKey,
  processedTriggers = [],
  escalationHours = { supervisor_hours: 24, senior_hours: 12 },
  now = new Date(),
}) => {
  if (triggerKey && processedTriggers.includes(triggerKey)) {
    return { escalated: false, reason: "TRIGGER_ALREADY_PROCESSED", level: currentLevel };
  }

  const idx = ESCALATION_LEVELS.indexOf(currentLevel);
  if (idx === -1 || idx >= ESCALATION_LEVELS.length - 1) {
    return {
      escalated: false,
      level: "HUMAN_INTERVENTION",
      flag_human_intervention: true,
      reason: "ALREADY_AT_TOP_LEVEL",
    };
  }

  const nextLevel = ESCALATION_LEVELS[idx + 1];
  const hoursAllowed =
    nextLevel === "SUPERVISOR"
      ? escalationHours.supervisor_hours || 24
      : nextLevel === "SENIOR_OFFICER"
        ? escalationHours.senior_hours || 12
        : 0;

  return {
    escalated: true,
    previous_level: currentLevel,
    level: nextLevel,
    next_deadline: hoursAllowed > 0 ? new Date(new Date(now).getTime() + hoursAllowed * 3600000) : null,
    flag_human_intervention: nextLevel === "HUMAN_INTERVENTION",
    trigger_key: triggerKey || null,
  };
};

module.exports = {
  evaluateTaskDependencies,
  detectHandoffLoop,
  verifyFieldEvidence,
  evaluateCitizenSilence,
  classifyHotspotPattern,
  computeNextEscalation,
  ESCALATION_LEVELS,
};
