
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");

const {
  confirmGrievance,
} = require("../controllers/grievanceController");

const {
  generateGrievanceId,
} = require("../services/idGenerator");


const runTest = async () => {
  let confirmedGrievanceId = null;
  let missingGrievanceId = null;

  try {
    await connectDB();

    console.log("\n🔍 Testing Confirmation Edge Cases...\n");

    // Step 1: Create an already-confirmed grievance
    confirmedGrievanceId = generateGrievanceId();
    missingGrievanceId = generateGrievanceId();

    await Grievance.create({
      grievance_id: confirmedGrievanceId,
      complaint_text: "Test grievance already confirmed.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: true,
      category_id: "C006",
      category_confidence: 0.95,
      human_review_required: false,
      status: "SUBMITTED",
    });

    console.log("✅ Already-confirmed grievance created.");

    // Step 2: Test duplicate confirmation
    const confirmedReq = {
      params: {
        grievance_id: confirmedGrievanceId,
      },
    };

    const confirmedRes = {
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

    await confirmGrievance(confirmedReq, confirmedRes);

    console.log("\n📩 Already Confirmed Response:");
    console.log(JSON.stringify(confirmedRes.responseData, null, 2));

    if (
      confirmedRes.statusCode !== 409 ||
      confirmedRes.responseData?.success !== false
    ) {
      throw new Error(
        "Already-confirmed grievance was incorrectly accepted."
      );
    }

    const savedGrievance = await Grievance.findOne({
      grievance_id: confirmedGrievanceId,
    });

    if (
      !savedGrievance ||
      savedGrievance.citizen_confirmed !== true ||
      savedGrievance.status !== "SUBMITTED"
    ) {
      throw new Error(
        "Already-confirmed grievance state changed unexpectedly."
      );
    }

    console.log("✅ Repeated confirmation correctly rejected (409).");
    console.log("✅ Existing grievance state preserved.");

    // Step 3: Test missing grievance ID
    const missingReq = {
      params: {
        grievance_id: missingGrievanceId,
      },
    };

    const missingRes = {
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

    await confirmGrievance(missingReq, missingRes);

    console.log("\n📩 Missing Grievance Response:");
    console.log(JSON.stringify(missingRes.responseData, null, 2));

    if (
      missingRes.statusCode !== 404 ||
      missingRes.responseData?.success !== false
    ) {
      throw new Error(
        "Missing grievance did not return the expected 404 response."
      );
    }

    console.log("✅ Missing grievance correctly rejected (404).");

    // Step 4: Verify no audit log was created for failed requests
    const unexpectedAudit = await AuditLog.findOne({
      entity_id: {
        $in: [confirmedGrievanceId, missingGrievanceId],
      },
      action: "CITIZEN_CONFIRMED_GRIEVANCE",
    });

    if (unexpectedAudit) {
      throw new Error(
        "Unexpected confirmation audit log found for rejected requests."
      );
    }

    console.log("✅ No false confirmation audit log created.");

    console.log("\n🎉 Confirmation Edge Cases Test Passed!");

  } catch (error) {
    console.error("\n❌ Test failed:", error);
    process.exitCode = 1;

  } finally {
    if (confirmedGrievanceId) {
      await AuditLog.deleteMany({
        entity_id: confirmedGrievanceId,
      });

      await Grievance.deleteOne({
        grievance_id: confirmedGrievanceId,
      });

      console.log("\n🧹 Test records cleaned up.");
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
