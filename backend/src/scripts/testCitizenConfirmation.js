require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");

const {
  processGrievanceDraft,
} = require("../orchestrator/grievanceOrchestrator");

const {
  confirmGrievance,
} = require("../controllers/grievanceController");


const runTest = async () => {
  let testGrievanceId = null;

  try {
    await connectDB();

    console.log("\n🧪 Testing Citizen Confirmation API...\n");

    // Step 1: Create a test grievance draft
    const result = await processGrievanceDraft({
      complaint_text:
        "Garbage collection has not happened in our locality for five days and waste is accumulating near homes.",
      language: "English",
      intake_channel: "WEB",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    testGrievanceId = result.grievance_id;

    console.log("✅ Test grievance created:", testGrievanceId);

    // Step 2: Simulate API request
    const req = {
      params: {
        grievance_id: testGrievanceId,
      },
    };

    const res = {
      statusCode: 200,

      status(code) {
        this.statusCode = code;
        return this;
      },

      json(data) {
        this.responseData = data;
        return this;
      },
    };

    // Step 3: Execute confirmation controller
    await confirmGrievance(req, res);

    console.log("\n📩 API Response:");
    console.log(JSON.stringify(res.responseData, null, 2));

    if (
      res.statusCode !== 200 ||
      res.responseData?.success !== true
    ) {
      throw new Error("Citizen confirmation API failed.");
    }

    // Step 4: Verify MongoDB persistence
    const savedGrievance = await Grievance.findOne({
      grievance_id: testGrievanceId,
    });

    if (!savedGrievance) {
      throw new Error("Confirmed grievance not found.");
    }

    if (savedGrievance.citizen_confirmed !== true) {
      throw new Error("Citizen confirmation was not saved.");
    }

    if (
      !["SUBMITTED", "UNDER_REVIEW"].includes(
        savedGrievance.status
      )
    ) {
      throw new Error("Unexpected grievance status.");
    }

    console.log("\n✅ Citizen confirmation saved.");
    console.log("✅ Grievance status:", savedGrievance.status);

    // Step 5: Verify audit log
    const audit = await AuditLog.findOne({
      entity_id: testGrievanceId,
      action: "CITIZEN_CONFIRMED_GRIEVANCE",
    });

    if (!audit) {
      throw new Error("Citizen confirmation audit log missing.");
    }

    console.log("✅ Confirmation audit log verified.");
    console.log("\n🎉 Citizen Confirmation test passed!");

  } catch (error) {
    console.error("\n❌ Test failed:", error);
    process.exitCode = 1;

  } finally {
    if (testGrievanceId) {
      await AuditLog.deleteMany({
        entity_id: testGrievanceId,
      });

      await Grievance.deleteMany({
        grievance_id: testGrievanceId,
      });

      console.log("\n🧹 Test grievance and audit logs cleaned up.");
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
