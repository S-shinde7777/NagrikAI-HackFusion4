
const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema(
  {
    category_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
    },
    subcategory: {
      type: String,
      required: true,
    },
    responsible_department_id: {
      type: String,
      required: true,
    },
    responsible_department: String,
    default_assignee: String,
    sla_days: {
      type: Number,
      required: true,
    },
    sensitive: {
      type: Boolean,
      default: false,
    },
    identity_hiding: {
      type: Boolean,
      default: false,
    },
    default_priority: String,
    auto_resolution_allowed: {
      type: Boolean,
      default: false,
    },
    policy_note: String,
  },
  {
    timestamps: true,
    collection: "categories",
  }
);

module.exports = mongoose.model("Category", categorySchema);
