require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const { executeAutonomousAction } = require("../agents/autonomousActionAgent");

const { generateTraceId } = require("../services/idGenerator");

const originalAuditCreate = AuditLog.create;

const simulateAuditFailure = () => {
  AuditLog.create = async () => {
    throw new Error("SIMULATED_AUDIT_FAILURE");
  };
};

const restoreAuditCreate = () => {
  AuditLog.create = originalAuditCreate;
};

const runTest = async () => {
  const testIds = [];

  try {
    await connectDB();

    console.log("\n🤖 Testing Autonomous Action Agent...\n");

    // TEST 1: Eligible grievance.
    const eligibleId = `TEST-ACTION-OK-${Date.now()}`;
    testIds.push(eligibleId);

    await Grievance.create({
      grievance_id: eligibleId,
      complaint_text:
        "Garbage collection has been missed in our locality for several days.",
      language: "English",
      category_id: "C006",
      category_confidence: 0.95,
      subcategory: "Missed waste collection",
      priority: "MEDIUM",
      status: "SUBMITTED",
      citizen_confirmed: true,
      human_review_required: false,
      sensitive: false,
      identity_hiding: false,
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
      data_origin: "SYNTHETIC_DEMO",
    });

    console.log("TEST 1: Eligible grievance");

    const successResult = await executeAutonomousAction({
      grievance_id: eligibleId,
      trace_id: generateTraceId(),
    });

    console.log(JSON.stringify(successResult, null, 2));

    // TEST 2: Citizen confirmation missing.
    const blockedId = `TEST-ACTION-BLOCK-${Date.now()}`;
    testIds.push(blockedId);

    await Grievance.create({
      grievance_id: blockedId,
      complaint_text: "A streetlight is not working in our locality.",
      language: "English",
      category_id: "C006",
      category_confidence: 0.95,
      status: "SUBMITTED",
      citizen_confirmed: false,
      human_review_required: false,
      sensitive: false,
      identity_hiding: false,
      data_origin: "SYNTHETIC_DEMO",
    });

    console.log("\nTEST 2: Missing citizen confirmation");

    try {
      await executeAutonomousAction({
        grievance_id: blockedId,
        trace_id: generateTraceId(),
      });

      throw new Error(
        "Safety test failed: Unconfirmed grievance was not blocked.",
      );
    } catch (error) {
      if (
        error.message !== "Action blocked: Citizen confirmation is required."
      ) {
        throw error;
      }

      console.log("✅ Action correctly blocked:");
      console.log(error.message);
    }

    // TEST 3: Audit failure must trigger rollback.
    const rollbackId = `TEST-ACTION-ROLLBACK-${Date.now()}`;
    testIds.push(rollbackId);

    await Grievance.create({
      grievance_id: rollbackId,
      complaint_text: "Garbage collection has been missed in our locality.",
      language: "English",
      category_id: "C006",
      category_confidence: 0.95,
      subcategory: "Missed waste collection",
      priority: "MEDIUM",
      status: "SUBMITTED",
      citizen_confirmed: true,
      human_review_required: false,
      sensitive: false,
      identity_hiding: false,
      data_origin: "SYNTHETIC_DEMO",
    });

    const originalGrievance = await Grievance.findOne({
      grievance_id: rollbackId,
    });

    const originalState = {
      status: originalGrievance.status,
      assigned_department_id: originalGrievance.assigned_department_id,
      assigned_officer: originalGrievance.assigned_officer,
      sla_days: originalGrievance.sla_days,
      sla_deadline: originalGrievance.sla_deadline,
    };

    console.log("\nTEST 3: Simulated audit failure and rollback");

    simulateAuditFailure();

    try {
      await executeAutonomousAction({
        grievance_id: rollbackId,
        trace_id: generateTraceId(),
      });

      throw new Error("Rollback test failed: Audit failure was not triggered.");
    } catch (error) {
      if (error.message !== "SIMULATED_AUDIT_FAILURE") {
        throw error;
      }

      console.log("✅ Simulated audit failure triggered.");
    } finally {
      restoreAuditCreate();
    }

    const restoredGrievance = await Grievance.findOne({
      grievance_id: rollbackId,
    });

    const remainingWorkOrder = await WorkOrder.findOne({
      grievance_id: rollbackId,
    });

    const restoredState = {
      status: restoredGrievance.status,
      assigned_department_id: restoredGrievance.assigned_department_id,
      assigned_officer: restoredGrievance.assigned_officer,
      sla_days: restoredGrievance.sla_days,
      sla_deadline: restoredGrievance.sla_deadline,
    };

    if (
      JSON.stringify(originalState) !== JSON.stringify(restoredState) ||
      remainingWorkOrder
    ) {
      throw new Error("Rollback verification failed.");
    }

    console.log("✅ Grievance state successfully restored.");
    console.log("✅ Mock Work Order successfully removed.");

    console.log("\n✅ Autonomous Action tests completed!");
  } catch (error) {
    console.error("\n❌ Test failed:", error);
    process.exitCode = 1;
  } finally {
    if (testIds.length > 0) {
      const testWorkOrders = await WorkOrder.deleteMany({
        grievance_id: { $in: testIds },
      });

      const testGrievances = await Grievance.deleteMany({
        grievance_id: { $in: testIds },
      });

      console.log(
        `🧹 Removed ${testWorkOrders.deletedCount} work orders and ${testGrievances.deletedCount} grievances.`,
      );
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
