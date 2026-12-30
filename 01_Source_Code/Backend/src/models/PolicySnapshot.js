const mongoose = require("mongoose");

const policySnapshotSchema = new mongoose.Schema(
  {
    version: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    is_active: {
      type: Boolean,
      default: false,
      index: true,
    },
    checksum: {
      type: String,
      default: null,
    },
    departments: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    categories: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    local_rules: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    fields: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    activated_by: {
      type: String,
      default: "SYSTEM",
    },
    activated_at: {
      type: Date,
      default: null,
    },
    summary: {
      departments_count: { type: Number, default: 0 },
      categories_count: { type: Number, default: 0 },
      local_rules_count: { type: Number, default: 0 },
      fields_count: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    collection: "policy_snapshots",
  }
);

module.exports = mongoose.model("PolicySnapshot", policySnapshotSchema);
