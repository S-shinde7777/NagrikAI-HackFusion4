
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const {
  processGrievanceDraft,
} = require("../orchestrator/grievanceOrchestrator");

const runTest = async () => {
  let testGrievanceId = null;

  try {
    await connectDB();

    console.log("\n🤖 Testing Grievance Orchestrator...\n");

    const result = await processGrievanceDraft({
      complaint_text:
        "Garbage collection has not happened in our locality for five days and waste is accumulating near homes.",
      language: "English",
      intake_channel: "WEB",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    testGrievanceId = result.grievance_id;

    console.log("\n✅ Orchestration completed!\n");

    console.log(
      JSON.stringify(result, null, 2)
    );

    const savedGrievance = await Grievance.findOne({
      grievance_id: testGrievanceId,
    });

    if (!savedGrievance) {
      throw new Error("Test grievance was not found in MongoDB.");
    }

    if (
      savedGrievance.status !== "DRAFT" ||
      savedGrievance.citizen_confirmed !== false
    ) {
      throw new Error(
        "Safety check failed: Draft status or citizen confirmation changed."
      );
    }

    // Verify AI results were persisted in MongoDB
if (
  savedGrievance.ai_summary !== result.intake.summary ||
  savedGrievance.sentiment !== result.intake.sentiment ||
  savedGrievance.priority !== result.intake.urgency ||
  savedGrievance.category_id !== result.classification.category_id ||
  savedGrievance.subcategory !== result.classification.subcategory ||
  savedGrievance.category_confidence !== result.classification.confidence
) {
  throw new Error(
    "Persistence check failed: AI analysis was not saved correctly."
  );
}

if (
  savedGrievance.clarification_required !==
  result.intake.clarification_required
) {
  throw new Error(
    "Persistence check failed: Clarification data mismatch."
  );
}

console.log("✅ AI analysis successfully persisted in MongoDB.");
console.log("✅ Classification data successfully persisted.");
console.log("✅ Clarification data successfully persisted.");

    const workOrder = await WorkOrder.findOne({
      grievance_id: testGrievanceId,
    });

    if (workOrder) {
      throw new Error(
        "Safety check failed: WorkOrder created before citizen confirmation."
      );
    }

    console.log("\n✅ Draft status verified.");
    console.log("✅ Citizen confirmation is still false.");
    console.log("✅ No WorkOrder was created.");
    console.log("\n🎉 Grievance Orchestrator test passed!");
  } catch (error) {
    console.error("\n❌ Test failed:", error);
    process.exitCode = 1;
  } finally {
    if (testGrievanceId) {
      await AuditLog.deleteMany({
        entity_id: testGrievanceId,
      });

      const workOrders = await WorkOrder.deleteMany({
        grievance_id: testGrievanceId,
      });

      const grievances = await Grievance.deleteMany({
        grievance_id: testGrievanceId,
      });

      console.log(
        `\n🧹 Cleanup: ${grievances.deletedCount} grievances and ${workOrders.deletedCount} work orders removed.`
      );
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
