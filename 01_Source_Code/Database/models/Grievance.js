const mongoose = require("mongoose");

const grievanceSchema = new mongoose.Schema(
  {
    // Unique public tracking ID
    grievance_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // Citizen complaint
    complaint_text: {
      type: String,
      required: true,
      trim: true,
    },

    language: {
      type: String,
      enum: ["English", "Hindi", "Marathi", "Other"],
      default: "Other",
    },

    intake_channel: {
      type: String,
      enum: ["WEB", "WHATSAPP", "VOICE", "TEXT"],
      default: "WEB",
    },

    citizen_confirmed: {
      type: Boolean,
      default: false,
    },

    clarification_required: {
      type: Boolean,
      default: false,
    },

    clarification_question: {
      type: String,
      default: null,
    },

        clarification_response: {
      type: String,
      default: null,
      maxlength: 2000,
    },

    clarification_submitted_at: {
      type: Date,
      default: null,
    },

    clarification_attempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Structured complaint information
    category_id: {
      type: String,
      default: null,
      index: true,
    },

    subcategory: {
      type: String,
      default: null,
    },

    department_id: {
      type: String,
      default: null,
      index: true,
    },

    broad_location_taluka: String,
    broad_location_locality: String,

    // AI recommendations
    ai_summary: {
      type: String,
      default: null,
    },

    sentiment: {
      type: String,
      enum: ["POSITIVE", "NEUTRAL", "NEGATIVE", "UNKNOWN"],
      default: "UNKNOWN",
    },

    category_confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0,
    },

    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
      default: "MEDIUM",
    },

    // Policy and human review
    sensitive: {
      type: Boolean,
      default: false,
    },

    identity_hiding: {
      type: Boolean,
      default: false,
    },

    human_review_required: {
      type: Boolean,
      default: true,
    },

    human_review_reason: {
      type: String,
      default: null,
    },

    // Department assignment
    assigned_department_id: {
      type: String,
      default: null,
    },

    assigned_officer: {
      type: String,
      default: null,
    },

    // SLA management
    sla_days: {
      type: Number,
      default: null,
    },

    sla_deadline: {
      type: Date,
      default: null,
      index: true,
    },

    // Duplicate detection
    duplicate_group_id: {
      type: String,
      default: null,
      index: true,
    },

    possible_duplicate_ids: {
      type: [String],
      default: [],
    },

    duplicate_review_status: {
      type: String,
      enum: ["NOT_CHECKED", "PENDING_REVIEW", "CONFIRMED", "REJECTED"],
      default: "NOT_CHECKED",
    },

    // Grievance lifecycle
    status: {
      type: String,
      enum: [
        "DRAFT",
        "SUBMITTED",
        "UNDER_REVIEW",
        "ASSIGNED",
        "IN_PROGRESS",
        "RESOLVED",
        "REOPENED",
        "REJECTED",
      ],
      default: "DRAFT",
      index: true,
    },

    resolution_text: {
      type: String,
      default: null,
    },

    resolution_actor: {
      type: String,
      default: null,
    },

    resolved_at: {
      type: Date,
      default: null,
    },

    resolution_status: {
      type: String,
      enum: ["NOT_SUBMITTED", "PENDING_REVIEW", "APPROVED", "REJECTED"],
      default: "NOT_SUBMITTED",
    },

    resolution_submitted_by: {
      type: String,
      default: null,
    },

    resolution_submitted_at: {
      type: Date,
      default: null,
    },

    resolution_reviewed_at: {
      type: Date,
      default: null,
    },

    resolution_review_note: {
      type: String,
      default: null,
    },

    // EXT-01: Live policy & schema versioning
    policy_version: {
      type: String,
      default: "V1",
      index: true,
    },
    policy_answers: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    missing_required_fields: {
      type: [String],
      default: [],
    },
    evidence_mode: {
      type: String,
      enum: ["standard", "before_after", "officer_note"],
      default: "standard",
    },
    escalation_hours: {
      supervisor_hours: { type: Number, default: 24 },
      senior_hours: { type: Number, default: 12 },
    },
    policy_change_history: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    // EXT-02: Adversarial input / prompt injection defense
    adversarial_detected: {
      type: Boolean,
      default: false,
      index: true,
    },
    adversarial_flags: {
      type: [String],
      default: [],
    },
    sanitized_complaint_text: {
      type: String,
      default: null,
    },

    // EXT-05: Silent citizens, draft resume & idempotency
    idempotency_key: {
      type: String,
      default: null,
      sparse: true,
      unique: true,
      index: true,
    },
    draft_resume_token: {
      type: String,
      default: null,
      index: true,
    },
    last_clarification_prompt_at: {
      type: Date,
      default: null,
    },
    reminder_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    reminder_sent_at: {
      type: Date,
      default: null,
    },
    urgent_unanswered_flag: {
      type: Boolean,
      default: false,
      index: true,
    },

    // EXT-07: Reopening & hierarchical SLA escalation
    escalation_level: {
      type: String,
      enum: [
        "DUTY_OFFICER",
        "SUPERVISOR",
        "SENIOR_OFFICER",
        "HUMAN_INTERVENTION",
      ],
      default: "DUTY_OFFICER",
      index: true,
    },
    escalation_owner: {
      type: String,
      default: null,
    },
    escalation_deadline: {
      type: Date,
      default: null,
    },
    escalation_history: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    processed_escalation_triggers: {
      type: [String],
      default: [],
    },
    human_intervention_required: {
      type: Boolean,
      default: false,
      index: true,
    },
    reopened_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    dispute_reason: {
      type: String,
      default: null,
    },
    disputed_at: {
      type: Date,
      default: null,
    },

    // Demo data identification
    data_origin: {
      type: String,
      default: "SYNTHETIC_DEMO",
    },
  },
  {
    timestamps: true,
    collection: "grievances",
  },
);

module.exports = mongoose.model("Grievance", grievanceSchema);
