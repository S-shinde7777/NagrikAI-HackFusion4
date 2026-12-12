
const mongoose = require("mongoose");

const grievanceHistorySchema = new mongoose.Schema(
  {
    grievance_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    complaint_text: {
      type: String,
      required: true,
    },
    category_id: {
      type: String,
      required: true,
      index: true,
    },
    category: String,
    subcategory: String,
    department_id: {
      type: String,
      required: true,
      index: true,
    },
    broad_location_taluka: String,
    broad_location_locality: String,
    submission_date: String,
    resolution_date: String,
    status: String,
    resolution_text: String,
    citizen_feedback: String,
    priority: String,
    sla_days: Number,
    sensitive: Boolean,
    identity_hiding: Boolean,
    resolution_actor: String,
    ai_auto_closed: Boolean,
    data_origin: String,
  },
  {
    timestamps: true,
    collection: "grievancehistory",
  }
);

grievanceHistorySchema.index({
  complaint_text: "text",
  resolution_text: "text",
  category: "text",
  subcategory: "text",
});

module.exports = mongoose.model(
  "GrievanceHistory",
  grievanceHistorySchema
);
