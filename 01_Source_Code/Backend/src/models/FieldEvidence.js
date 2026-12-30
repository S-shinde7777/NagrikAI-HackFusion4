const mongoose = require("mongoose");

const fieldEvidenceSchema = new mongoose.Schema(
  {
    evidence_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    grievance_id: {
      type: String,
      required: true,
      index: true,
    },
    work_order_id: {
      type: String,
      default: null,
      index: true,
    },
    department_id: {
      type: String,
      default: null,
      index: true,
    },
    submitted_by: {
      type: String,
      required: true,
    },
    before_photo: {
      filename: { type: String, default: null },
      original_name: { type: String, default: null },
      mime_type: { type: String, default: null },
      size_bytes: { type: Number, default: 0 },
      sha256: { type: String, default: null },
      timestamp: { type: Date, default: null },
      location: { type: String, default: null },
      width: { type: Number, default: null },
      height: { type: Number, default: null },
    },
    after_photo: {
      filename: { type: String, default: null },
      original_name: { type: String, default: null },
      mime_type: { type: String, default: null },
      size_bytes: { type: Number, default: 0 },
      sha256: { type: String, default: null },
      timestamp: { type: Date, default: null },
      location: { type: String, default: null },
      width: { type: Number, default: null },
      height: { type: Number, default: null },
    },
    complaint_location: {
      type: String,
      default: null,
    },
    officer_note: {
      type: String,
      default: null,
    },
    assessment: {
      verdict: {
        type: String,
        enum: [
          "PLAUSIBLE_NEEDS_HUMAN_APPROVAL",
          "SUSPICIOUS_NEEDS_REVIEW",
          "UNCERTAIN_REQUEST_EVIDENCE",
        ],
        default: "UNCERTAIN_REQUEST_EVIDENCE",
      },
      matched: { type: [String], default: [] },
      suspicious: { type: [String], default: [] },
      uncertain: { type: [String], default: [] },
      requires_human_review: { type: Boolean, default: true },
      ai_alone_can_close: { type: Boolean, default: false },
      similarity_score: { type: Number, default: null },
      reused_across_cases: { type: Boolean, default: false },
      reused_from_evidence_id: { type: String, default: null },
    },
    review_status: {
      type: String,
      enum: ["PENDING_HUMAN_REVIEW", "ADDITIONAL_EVIDENCE_REQUESTED", "REVIEWED_ACCEPTED", "REVIEWED_REJECTED"],
      default: "PENDING_HUMAN_REVIEW",
      index: true,
    },
    reviewed_by: {
      type: String,
      default: null,
    },
    review_note: {
      type: String,
      default: null,
    },
    reviewed_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "field_evidence",
  }
);

module.exports = mongoose.model("FieldEvidence", fieldEvidenceSchema);
