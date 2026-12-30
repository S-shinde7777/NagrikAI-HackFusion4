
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
  let grievanceId = null;
  let originalAuditCreate = null;

  try {
    await connectDB();

    console.log("\n🔍 Testing Confirmation Audit Rollback...\n");

    grievanceId = generateGrievanceId();

    // Step 1: Create a DRAFT grievance
    await Grievance.create({
      grievance_id: grievanceId,
      complaint_text: "Test grievance for audit rollback.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: false,
      category_id: "C006",
      category_confidence: 0.95,
      human_review_required: false,
      status: "DRAFT",
    });

    console.log("✅ Test grievance created.");

    // Step 2: Simulate audit logging failure
    originalAuditCreate = AuditLog.create;

    AuditLog.create = async () => {
      throw new Error("SIMULATED_AUDIT_FAILURE");
    };

    // Step 3: Call confirmation controller
    const req = {
      params: {
        grievance_id: grievanceId,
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

    // Step 4: Expect server error
    if (
      res.statusCode !== 500 ||
      res.responseData?.success !== false
    ) {
      throw new Error(
        "Expected HTTP 500 after simulated audit failure."
      );
    }

    console.log("✅ Audit failure correctly returned HTTP 500.");

    // Step 5: Verify original grievance state
    const savedGrievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    if (
      !savedGrievance ||
      savedGrievance.status !== "DRAFT" ||
      savedGrievance.citizen_confirmed !== false
    ) {
      throw new Error(
        "Rollback failed: Original grievance state was not restored."
      );
    }

    console.log("✅ Original grievance status restored.");
    console.log("✅ Citizen confirmation remains false.");

    // Step 6: Verify no confirmation audit log exists
    const audit = await AuditLog.findOne({
      entity_id: grievanceId,
      action: "CITIZEN_CONFIRMED_GRIEVANCE",
    });

    if (audit) {
      throw new Error(
        "Unexpected confirmation audit log exists."
      );
    }

    console.log("✅ No incomplete confirmation audit log exists.");

    console.log("\n🎉 Audit Rollback Test Passed!");

  } catch (error) {
    console.error("\n❌ Test failed:", error);
    process.exitCode = 1;

  } finally {
    // Restore original AuditLog.create
    if (originalAuditCreate) {
      AuditLog.create = originalAuditCreate;
    }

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
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
