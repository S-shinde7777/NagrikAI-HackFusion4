const mongoose = require("mongoose");

const transferEntrySchema = new mongoose.Schema(
  {
    from_department_id: { type: String, required: true },
    to_department_id: { type: String, required: true },
    reason: { type: String, required: true },
    progress_made: { type: Boolean, default: false },
    transferred_by: { type: String, default: "SYSTEM" },
    transferred_at: { type: Date, default: Date.now },
    blocked_as_loop: { type: Boolean, default: false },
  },
  { _id: false }
);

const departmentTaskSchema = new mongoose.Schema(
  {
    task_id: {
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
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    department_id: {
      type: String,
      required: true,
      index: true,
    },
    assigned_officer: {
      type: String,
      default: null,
    },
    deadline: {
      type: Date,
      default: null,
    },
    mandatory: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ["BLOCKED", "READY", "ACTIVE", "COMPLETED", "ESCALATED_LOOP"],
      default: "READY",
      index: true,
    },
    depends_on: {
      type: [String],
      default: [],
    },
    transfer_history: {
      type: [transferEntrySchema],
      default: [],
    },
    loop_detected: {
      type: Boolean,
      default: false,
      index: true,
    },
    loop_alert_reason: {
      type: String,
      default: null,
    },
    senior_officer_owner: {
      type: String,
      default: null,
    },
    completed_at: {
      type: Date,
      default: null,
    },
    completion_note: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "department_tasks",
  }
);

module.exports = mongoose.model("DepartmentTask", departmentTaskSchema);
