
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../config/db");
const { loadAllData } = require("../config/dataLoader");

const Category = require("../models/Category");
const Department = require("../models/Department");
const GrievanceHistory = require("../models/GrievanceHistory");

// Convert CSV boolean values into JavaScript booleans
const toBoolean = (value) => {
  return String(value).toLowerCase() === "true";
};

// Convert CSV records into database-compatible data
const prepareCategories = (records) =>
  records.map((record) => ({
    ...record,
    sla_days: Number(record.sla_days),
    sensitive: toBoolean(record.sensitive),
    identity_hiding: toBoolean(record.identity_hiding),
    auto_resolution_allowed: toBoolean(
      record.auto_resolution_allowed
    ),
  }));

const prepareDepartments = (records) =>
  records.map((record) => ({
    ...record,
    is_real_contact: toBoolean(record.is_real_contact),
  }));

const prepareHistory = (records) =>
  records.map((record) => ({
    ...record,
    sla_days: Number(record.sla_days),
    sensitive: toBoolean(record.sensitive),
    identity_hiding: toBoolean(record.identity_hiding),
    ai_auto_closed: toBoolean(record.ai_auto_closed),
  }));

// Insert or update records without creating duplicates
const importRecords = async (Model, records, idField) => {
  const operations = records.map((record) => ({
    updateOne: {
      filter: { [idField]: record[idField] },
      update: { $set: record },
      upsert: true,
    },
  }));

  if (operations.length > 0) {
    await Model.bulkWrite(operations);
  }
};

const seedDatabase = async () => {
  try {
    await connectDB();

    console.log("\n📥 Loading and validating CSV datasets...");

    const data = await loadAllData();

    console.log("\n📦 Importing records into MongoDB...");

    await importRecords(
      Category,
      prepareCategories(data.categories),
      "category_id"
    );

    console.log("✅ Categories imported:", data.categories.length);

    await importRecords(
      Department,
      prepareDepartments(data.departments),
      "department_id"
    );

    console.log("✅ Departments imported:", data.departments.length);

    await importRecords(
      GrievanceHistory,
      prepareHistory(data.grievanceHistory),
      "grievance_id"
    );

    console.log(
      "✅ Grievance history imported:",
      data.grievanceHistory.length
    );

    console.log("\n🎉 Database seeding completed successfully!");
  } catch (error) {
    console.error("\n❌ Database seeding failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

seedDatabase();
