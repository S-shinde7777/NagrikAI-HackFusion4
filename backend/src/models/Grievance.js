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
