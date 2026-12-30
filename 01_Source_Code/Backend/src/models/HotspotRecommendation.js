const mongoose = require("mongoose");

const hotspotRecommendationSchema = new mongoose.Schema(
  {
    hotspot_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    category_id: {
      type: String,
      required: true,
      index: true,
    },
    department_id: {
      type: String,
      default: null,
    },
    taluka: {
      type: String,
      default: "Unknown",
      index: true,
    },
    locality: {
      type: String,
      default: "Unknown",
      index: true,
    },
    pattern: {
      type: String,
      enum: [
        "SINGLE_INCIDENT",
        "MULTIPLE_REPORTS_OF_ONE_INCIDENT",
        "MONITORING_REQUIRED",
        "RECURRING_HOTSPOT",
      ],
      required: true,
      index: true,
    },
    span_days: {
      type: Number,
      default: 0,
    },
    cited_cases: {
      type: [
        {
          grievance_id: String,
          created_at: Date,
          status: String,
          locality: String,
          taluka: String,
        },
      ],
      default: [],
    },
    possible_root_cause: {
      type: String,
      default: null,
    },
    uncertainty_note: {
      type: String,
      default: null,
    },
    preventive_recommendation: {
      type: String,
      default: null,
    },
    propose_preventive_inspection: {
      type: Boolean,
      default: false,
    },
    review_status: {
      type: String,
      enum: ["PENDING_REVIEW", "APPROVED_INSPECTION", "DISMISSED", "MONITORING"],
      default: "PENDING_REVIEW",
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
    is_mock_recommendation: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: "hotspot_recommendations",
  }
);

module.exports = mongoose.model("HotspotRecommendation", hotspotRecommendationSchema);
