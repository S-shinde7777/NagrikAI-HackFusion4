const mongoose = require("mongoose");

const workOrderSchema = new mongoose.Schema(
  {
    work_order_id: {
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
    department_id: {
      type: String,
      required: true,
      index: true,
    },
    department_name: {
      type: String,
      required: true,
    },
    assigned_officer: {
      type: String,
      default: null,
    },
    task_description: {
      type: String,
      required: true,
    },
    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
      default: "MEDIUM",
    },
    status: {
      type: String,
      enum: [
        "CREATED",
        "ACCEPTED",
        "IN_PROGRESS",
        "COMPLETED",
        "CANCELLED",
      ],
      default: "CREATED",
      index: true,
    },
    due_date: {
      type: Date,
      default: null,
    },
    completion_note: {
      type: String,
      default: null,
    },
    is_mock: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: "workorders",
  }
);

module.exports = mongoose.model("WorkOrder", workOrderSchema);