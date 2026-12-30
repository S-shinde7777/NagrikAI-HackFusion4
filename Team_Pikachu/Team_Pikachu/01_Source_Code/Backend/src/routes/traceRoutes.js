const express = require("express");
const AuditLog = require("../models/AuditLog");
const { maskPII } = require("../services/promptInjectionGaurd");

const router = express.Router();

const PUBLIC_ACTIONS = {
  GRIEVANCE_DRAFT_CREATED: "Your grievance draft was created.",
  INTAKE_ANALYSIS_COMPLETED: "AI completed initial complaint analysis.",
  CLASSIFICATION_COMPLETED: "AI identified the grievance category.",
  POLICY_SAFETY_EVALUATED: "Safety and policy checks were completed.",
  PROMPT_INJECTION_BLOCKED: "Potentially unsafe instructions were isolated and blocked.",
  RAG_ANALYSIS_COMPLETED: "AI completed knowledge-base analysis.",
  DUPLICATE_DETECTION_COMPLETED: "Similar grievance checks were completed.",
  MOCK_WORK_ORDER_CREATED: "A department work order was created.",
  POLICY_UPDATE_ACTIVATED: "Live policy snapshot was activated.",
  TASK_HANDOFF_LOOP_DETECTED: "Department hand-off loop stopped for senior review.",
  FIELD_EVIDENCE_ASSESSED: "Field evidence verification completed (pending human review).",
  GRIEVANCE_DISPUTED_REOPENED: "Grievance was reopened after citizen dispute.",
  GRIEVANCE_SLA_ESCALATED: "Grievance escalated to the next oversight level.",
  GRIEVANCE_ORCHESTRATION_FAILED: "Grievance processing encountered an issue.",
};

router.get("/:trace_id", async (req, res) => {
  try {
    const { trace_id } = req.params;

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(trace_id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid trace ID.",
      });
    }

    const logs = await AuditLog.find({ trace_id })
      .select("action actor_type agent_name action_status policy_result createdAt")
      .sort({ createdAt: 1 })
      .lean();

    if (!logs.length) {
      return res.status(404).json({
        success: false,
        message: "No trace information found.",
      });
    }

    const timeline = logs.map((log) => {
      const knownAgentNames = [
        "IntakeAgent",
        "ClassificationAgent",
        "PolicySafetyAgent",
        "RAGAgent",
        "DuplicateDetectionAgent",
        "AutonomousActionAgent",
      ];

      return {
        stage: maskPII(PUBLIC_ACTIONS[log.action] || "An activity was recorded."),
        agent:
          knownAgentNames.includes(log.agent_name)
            ? log.agent_name
            : log.actor_type === "SYSTEM"
              ? "System"
              : "Processing Agent",
        status: log.action_status,
        policy_result: log.policy_result || "NOT_APPLICABLE",
        timestamp: log.createdAt,
      };
    });

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      trace_id,
      total_events: timeline.length,
      timeline,
    });
  } catch (error) {
    console.error("Public trace API error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve trace information.",
    });
  }
});

module.exports = router;
