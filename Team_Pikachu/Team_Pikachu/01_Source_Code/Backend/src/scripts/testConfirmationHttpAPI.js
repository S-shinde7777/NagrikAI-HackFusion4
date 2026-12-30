
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");

const {
  generateGrievanceId,
} = require("../services/idGenerator");


const runTest = async () => {
  let grievanceId = null;

  try {
    await connectDB();

    console.log("\n🌐 Testing Real HTTP Confirmation API...\n");

    // Step 1: Create a test DRAFT grievance
    grievanceId = generateGrievanceId();

    await Grievance.create({
      grievance_id: grievanceId,
      complaint_text:
        "Garbage collection has not happened in our locality.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: false,
      category_id: "C006",
      category_confidence: 0.95,
      human_review_required: false,
      status: "DRAFT",
    });

    console.log("✅ Test grievance created:", grievanceId);

    // Step 2: Send an actual HTTP request
    const apiUrl =
      `http://localhost:${process.env.PORT || 5000}` +
      `/api/grievances/${grievanceId}/confirm`;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    });

    const responseData = await response.json();

    console.log("\n📩 HTTP Status:", response.status);
    console.log("📩 API Response:");
    console.log(JSON.stringify(responseData, null, 2));

    // Step 3: Verify HTTP response
    if (
      response.status !== 200 ||
      responseData.success !== true
    ) {
      throw new Error("HTTP confirmation API request failed.");
    }

    console.log("\n✅ Real HTTP API request successful.");

    // Step 4: Verify MongoDB state
    const savedGrievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    if (
      !savedGrievance ||
      savedGrievance.citizen_confirmed !== true ||
      savedGrievance.status !== "SUBMITTED"
    ) {
      throw new Error(
        "HTTP API did not persist the expected grievance state."
      );
    }

    console.log("✅ MongoDB confirmation state verified.");

    // Step 5: Verify audit log
    const audit = await AuditLog.findOne({
      entity_id: grievanceId,
      action: "CITIZEN_CONFIRMED_GRIEVANCE",
    });

    if (!audit) {
      throw new Error("Confirmation audit log missing.");
    }

    console.log("✅ Confirmation audit log verified.");

    console.log("\n🎉 HTTP Integration Test Passed!");

  } catch (error) {
    console.error("\n❌ HTTP Integration Test Failed:", error);
    process.exitCode = 1;

  } finally {
    if (grievanceId) {
      await AuditLog.deleteMany({
        entity_id: grievanceId,
      });

      await Grievance.deleteOne({
        grievance_id: grievanceId,
      });

      console.log("\n🧹 Test records cleaned up.");
    }

    await mongoose.disconnect();
    console.log("🔌 Test database connection closed.");
  }
};

runTest();
