
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    // Who performed the action?
    actor_type: {
      type: String,
      enum: ["CITIZEN", "AI_AGENT", "AI_SYSTEM", "HUMAN_OFFICER", "ADMIN", "SYSTEM"],
      required: true,
      index: true,
    },

    actor_id: {
      type: String,
      default: null,
    },

    // What action was performed?
    action: {
      type: String,
      required: true,
      index: true,
    },

    entity_type: {
      type: String,
      enum: [
        "GRIEVANCE",
        "WORK_ORDER",
        "DUPLICATE_GROUP",
        "USER",
        "SYSTEM",
        "POLICY",
        "TASK",
        "EVIDENCE",
        "HOTSPOT",
      ],
      required: true,
    },

    entity_id: {
      type: String,
      default: null,
      index: true,
    },

    // AI observability information
    agent_name: {
      type: String,
      default: null,
    },

    tool_name: {
      type: String,
      default: null,
    },

    model_name: {
      type: String,
      default: null,
    },

    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: null,
    },

    // Policy gate result
    policy_rule: {
      type: String,
      default: null,
    },

    policy_result: {
      type: String,
      enum: ["PASSED", "BLOCKED", "HUMAN_REVIEW", "NOT_APPLICABLE"],
      default: "NOT_APPLICABLE",
    },

    // Short factual explanation, not private model reasoning
    decision_summary: {
      type: String,
      required: true,
    },

    // Action execution result
    action_status: {
      type: String,
      enum: ["SUCCESS", "FAILED", "PENDING"],
      default: "SUCCESS",
    },

    error_message: {
      type: String,
      default: null,
    },

    trace_id: {
      type: String,
      default: null,
      index: true,
    },

    // Structured, non-sensitive supporting metadata
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: "auditlogs",
  }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
