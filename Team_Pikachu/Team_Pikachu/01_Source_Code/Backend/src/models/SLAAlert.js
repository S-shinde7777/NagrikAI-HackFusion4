const mongoose = require("mongoose");

const slaAlertSchema = new mongoose.Schema(
  {
    grievance_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Grievance",
      required: true,
      index: true,
    },

    department_id: {
      type: String,
      required: true,
      index: true,
    },

    alert_type: {
      type: String,
      enum: ["DUE_SOON", "DUE_TODAY", "OVERDUE"],
      required: true,
    },

    sla_deadline: {
      type: Date,
      required: true,
    },

    status: {
      type: String,
      enum: ["ACTIVE", "ACKNOWLEDGED", "RESOLVED", "EXPIRED"],
      default: "ACTIVE",
      required: true,
      index: true,
    },

    acknowledged_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    acknowledged_at: {
      type: Date,
      default: null,
    },

    resolved_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    resolved_at: {
      type: Date,
      default: null,
    },

    resolution_note: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },

    last_detected_at: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: "slaalerts",
  },
);

// Prevent duplicate alerts for the same grievance, alert type and deadline.
slaAlertSchema.index(
  {
    grievance_id: 1,
    alert_type: 1,
    sla_deadline: 1,
  },
  {
    unique: true,
    name: "unique_grievance_sla_alert",
  },
);

// Efficient department-wise alert queries.
slaAlertSchema.index({
  department_id: 1,
  status: 1,
  createdAt: -1,
});

module.exports = mongoose.model("SLAAlert", slaAlertSchema);
