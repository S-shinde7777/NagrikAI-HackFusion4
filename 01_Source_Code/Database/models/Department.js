
const mongoose = require("mongoose");

const departmentSchema = new mongoose.Schema(
  {
    department_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    department_name: {
      type: String,
      required: true,
    },
    service_scope: String,
    jurisdiction_type: String,
    jurisdiction_mapping: String,
    contact_email_demo: String,
    contact_channel: String,
    mock_webhook_id: String,
    is_real_contact: {
      type: Boolean,
      default: false,
    },
    notes: String,
  },
  {
    timestamps: true,
    collection: "departments",
  }
);

module.exports = mongoose.model("Department", departmentSchema);
