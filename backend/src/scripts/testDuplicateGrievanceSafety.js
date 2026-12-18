require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const {
  confirmGrievance,
} = require("../controllers/grievanceController");

const {
  generateGrievanceId,
} = require("../services/idGenerator");


const runTest = async () => {
  let originalGrievanceId = null;
  let duplicateGrievanceId = null;

  try {
    await connectDB();

    console.log("\n🔍 Testing Duplicate Grievance Safety...\n");

    // Step 1: Generate two independent grievance IDs
    originalGrievanceId = generateGrievanceId();
    duplicateGrievanceId = generateGrievanceId();

    // Step 2: Create original grievance
    await Grievance.create({
      grievance_id: originalGrievanceId,
      complaint_text:
        "Garbage collection has not happened in our locality.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: true,
      category_id: "C006",
      subcategory: "Missed waste collection",
      category_confidence: 0.95,
      human_review_required: false,
      status: "SUBMITTED",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    // Step 3: Create possible duplicate grievance
    await Grievance.create({
      grievance_id: duplicateGrievanceId,
      complaint_text:
        "Garbage collection has not happened in our locality for several days.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: false,
      category_id: "C006",
      subcategory: "Missed waste collection",
      category_confidence: 0.95,
      human_review_required: true,
      human_review_reason: "POSSIBLE_DUPLICATES_REQUIRE_REVIEW",
      duplicate_review_status: "PENDING_REVIEW",
      possible_duplicate_ids: [originalGrievanceId],
      status: "DRAFT",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    console.log("✅ Original grievance created:", originalGrievanceId);
    console.log("✅ Possible duplicate created:", duplicateGrievanceId);

    // Step 4: Simulate citizen confirmation
    const req = {
      params: {
        grievance_id: duplicateGrievanceId,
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

    if (
      res.statusCode !== 200 ||
      res.responseData?.success !== true
    ) {
      throw new Error("Duplicate grievance confirmation failed.");
    }

    // Step 5: Verify human review
    const savedDuplicate = await Grievance.findOne({
      grievance_id: duplicateGrievanceId,
    });

    if (
      savedDuplicate.status !== "UNDER_REVIEW" ||
      savedDuplicate.citizen_confirmed !== true ||
      savedDuplicate.human_review_required !== true
    ) {
      throw new Error(
        "Safety failure: Possible duplicate was not sent for human review."
      );
    }

    console.log("\n✅ Duplicate sent for human review.");

    // Step 6: Verify original record still exists
    const savedOriginal = await Grievance.findOne({
      grievance_id: originalGrievanceId,
    });

    if (!savedOriginal) {
      throw new Error("Original grievance was deleted.");
    }

    console.log("✅ Original grievance preserved.");

    // Step 7: Verify no automatic merge
    if (
      savedDuplicate.duplicate_review_status !== "PENDING_REVIEW" ||
      savedDuplicate.possible_duplicate_ids.length !== 1 ||
      savedDuplicate.possible_duplicate_ids[0] !== originalGrievanceId
    ) {
      throw new Error("Duplicate relationship was modified unexpectedly.");
    }

    console.log("✅ Duplicate relationship preserved.");
    console.log("✅ No automatic merge performed.");

    // Step 8: Verify no WorkOrder
    const workOrder = await WorkOrder.findOne({
      grievance_id: duplicateGrievanceId,
    });

    if (workOrder) {
      throw new Error("WorkOrder created before duplicate review.");
    }

    console.log("✅ No WorkOrder created.");

    // Step 9: Verify audit log
    const audit = await AuditLog.findOne({
      entity_id: duplicateGrievanceId,
      action: "CITIZEN_CONFIRMED_GRIEVANCE",
    });

    if (!audit) {
      throw new Error("Confirmation audit log missing.");
    }

    console.log("✅ Confirmation audit log verified.");

    console.log("\n🎉 Duplicate Grievance Safety Test Passed!");

  } catch (error) {
    console.error("\n❌ Test failed:", error);
    process.exitCode = 1;

  } finally {
    if (originalGrievanceId || duplicateGrievanceId) {
      const ids = [
        originalGrievanceId,
        duplicateGrievanceId,
      ].filter(Boolean);

      await AuditLog.deleteMany({
        entity_id: { $in: ids },
      });

      await WorkOrder.deleteMany({
        grievance_id: { $in: ids },
      });

      await Grievance.deleteMany({
        grievance_id: { $in: ids },
      });

      console.log("\n🧹 Test records cleaned up.");
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
