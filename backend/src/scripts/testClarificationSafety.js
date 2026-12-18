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

    console.log("\n🔒 Testing Clarification Safety...\n");

    // Step 1: Create a test grievance
    const result = await processGrievanceDraft({
      complaint_text:
        "There is a problem in my locality and I need government assistance for resolving it.",
      language: "English",
      intake_channel: "WEB",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    testGrievanceId = result.grievance_id;

    console.log("✅ Test grievance created:", testGrievanceId);

    // Step 2: Simulate pending clarification
    const grievance = await Grievance.findOne({
      grievance_id: testGrievanceId,
    });

    grievance.clarification_required = true;
    grievance.clarification_question =
      "Please provide more details about the problem.";

    await grievance.save();

    console.log("✅ Clarification requirement enabled.");

    // Step 3: Simulate confirmation request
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

    await confirmGrievance(req, res);

    console.log("\n📩 API Response:");
    console.log(JSON.stringify(res.responseData, null, 2));

    // Step 4: Verify confirmation was blocked
    if (res.statusCode !== 409) {
      throw new Error(
        "Safety failure: Clarification-required grievance was not blocked."
      );
    }

    const savedGrievance = await Grievance.findOne({
      grievance_id: testGrievanceId,
    });

    if (
      savedGrievance.citizen_confirmed !== false ||
      savedGrievance.status !== "DRAFT"
    ) {
      throw new Error(
        "Safety failure: Grievance state changed unexpectedly."
      );
    }

    console.log("\n✅ Confirmation correctly blocked.");
    console.log("✅ Grievance remains DRAFT.");
    console.log("✅ Citizen confirmation remains false.");

    console.log("\n🎉 Clarification Safety Test Passed!");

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

      console.log("\n🧹 Test records cleaned up.");
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
