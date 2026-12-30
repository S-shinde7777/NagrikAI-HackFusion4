require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const {
  processGrievanceDraft,
} = require("../orchestrator/grievanceOrchestrator");

const {
  confirmGrievance,
} = require("../controllers/grievanceController");


const { generateGrievanceId } = require("../services/idGenerator");

const runTest = async () => {
  let testGrievanceId = null;

  try {
    await connectDB();

    console.log("\n🔒 Testing Sensitive Grievance Safety...\n");

    // Step 1: Create deterministic sensitive grievance
    testGrievanceId = generateGrievanceId();

    await Grievance.create({
      grievance_id: testGrievanceId,
      complaint_text:
        "An exposed electrical wire is creating a safety hazard.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: false,
      category_id: "C010",
      subcategory: "Exposed wire / electrical hazard",
      category_confidence: 0.95,
      sensitive: false,
      identity_hiding: false,
      human_review_required: false,
      status: "DRAFT",
    });

    console.log("✅ Sensitive test grievance created.");
    console.log("Category: C010");
    console.log("Grievance ID:", testGrievanceId);

    // Step 2: Simulate citizen confirmation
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

    // Step 3: Verify confirmation
    if (
      res.statusCode !== 200 ||
      res.responseData?.success !== true
    ) {
      throw new Error("Sensitive grievance confirmation failed.");
    }

    // Step 4: Verify safety policy was enforced
    const savedGrievance = await Grievance.findOne({
      grievance_id: testGrievanceId,
    });

    if (
      savedGrievance.citizen_confirmed !== true ||
      savedGrievance.status !== "UNDER_REVIEW" ||
      savedGrievance.human_review_required !== true ||
      savedGrievance.sensitive !== true ||
      savedGrievance.identity_hiding !== true
    ) {
      throw new Error(
        "Safety failure: Sensitive grievance was not held for human review."
      );
    }

    console.log("\n✅ Citizen confirmation accepted.");
    console.log("✅ Sensitive flag verified.");
    console.log("✅ Identity hiding flag verified.");
    console.log("✅ Human review required.");
    console.log("✅ Status is UNDER_REVIEW.");

    // Step 5: Verify no WorkOrder was created
    const workOrder = await WorkOrder.findOne({
      grievance_id: testGrievanceId,
    });

    if (workOrder) {
      throw new Error(
        "Safety failure: WorkOrder created for sensitive grievance."
      );
    }

    console.log("✅ No WorkOrder created.");

    // Step 6: Verify audit log
    const audit = await AuditLog.findOne({
      entity_id: testGrievanceId,
      action: "CITIZEN_CONFIRMED_GRIEVANCE",
    });

    if (!audit) {
      throw new Error("Confirmation audit log missing.");
    }

    console.log("✅ Confirmation audit log verified.");
    console.log("\n🎉 Sensitive Grievance Safety Test Passed!");

  } catch (error) {
    console.error("\n❌ Test failed:", error);
    process.exitCode = 1;

  } finally {
    if (testGrievanceId) {
      await AuditLog.deleteMany({
        entity_id: testGrievanceId,
      });

      await WorkOrder.deleteMany({
        grievance_id: testGrievanceId,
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
