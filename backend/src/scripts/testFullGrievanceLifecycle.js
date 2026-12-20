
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

const {
  executeAutonomousAction,
} = require("../agents/autonomousActionAgent");


const runTest = async () => {
  let grievanceId = null;
  let workOrderId = null;

  try {
    await connectDB();

    console.log("\n🚀 Starting Full Grievance Lifecycle Test...\n");

    // Step 1: Process citizen complaint through orchestrator
    const orchestrationResult = await processGrievanceDraft({
      complaint_text:
        "Garbage collection has not happened in our locality for the last five days.",
      language: "English",
      intake_channel: "WEB",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    grievanceId = orchestrationResult.grievance_id;

    console.log("✅ AI orchestration completed.");
    console.log("Grievance ID:", grievanceId);
    console.log("Initial status:", orchestrationResult.status);
    console.log(
      "Citizen confirmed:",
      orchestrationResult.citizen_confirmed
    );

    // Step 2: Verify draft state
    let grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    if (
      !grievance ||
      grievance.status !== "DRAFT" ||
      grievance.citizen_confirmed !== false
    ) {
      throw new Error("Initial draft safety verification failed.");
    }

    if (grievance.clarification_required === true) {
      throw new Error(
        "Test complaint requires clarification. Cannot continue this lifecycle."
      );
    }

    if (
      !grievance.category_id ||
      grievance.human_review_required === true
    ) {
      throw new Error(
        "Test complaint is not eligible for autonomous assignment."
      );
    }

    console.log("✅ Draft state and AI analysis verified.");

    // Step 3: Citizen confirmation through controller
    const confirmReq = {
      params: {
        grievance_id: grievanceId,
      },
    };

    const confirmRes = {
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

    await confirmGrievance(confirmReq, confirmRes);

    console.log("\n📩 Confirmation Response:");
    console.log(JSON.stringify(confirmRes.responseData, null, 2));

    if (
      confirmRes.statusCode !== 200 ||
      confirmRes.responseData?.success !== true
    ) {
      throw new Error("Citizen confirmation failed.");
    }

    console.log("✅ Citizen confirmation successful.");

    // Step 4: Verify submitted state
    grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    if (
      !grievance ||
      grievance.citizen_confirmed !== true ||
      grievance.status !== "SUBMITTED" ||
      grievance.human_review_required !== false
    ) {
      throw new Error("Submitted state verification failed.");
    }

    console.log("✅ Submitted state verified.");

    // Step 5: Execute autonomous action
    const actionResult = await executeAutonomousAction({
      grievance_id: grievanceId,
      trace_id: orchestrationResult.trace_id,
    });

    workOrderId = actionResult.work_order_id;

    console.log("\n📦 Autonomous Action Result:");
    console.log(JSON.stringify(actionResult, null, 2));

    if (
      actionResult.success !== true ||
      actionResult.is_mock !== true ||
      actionResult.external_department_contacted !== false
    ) {
      throw new Error("Autonomous action verification failed.");
    }

    console.log("✅ Mock WorkOrder created.");

    // Step 6: Verify final grievance state
    grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    if (
      !grievance ||
      grievance.status !== "ASSIGNED" ||
      !grievance.assigned_department_id ||
      !grievance.sla_deadline
    ) {
      throw new Error("Final grievance state verification failed.");
    }

    console.log("✅ Grievance assigned successfully.");
    console.log("✅ Department routing verified.");
    console.log("✅ SLA deadline verified.");

    // Step 7: Verify WorkOrder
    const workOrder = await WorkOrder.findOne({
      work_order_id: workOrderId,
    });

    if (
      !workOrder ||
      workOrder.grievance_id !== grievanceId ||
      workOrder.status !== "CREATED" ||
      workOrder.is_mock !== true
    ) {
      throw new Error("WorkOrder verification failed.");
    }

    console.log("✅ WorkOrder database record verified.");

    // Step 8: Verify audit logs
    const auditLogs = await AuditLog.find({
      entity_id: {
        $in: [grievanceId, workOrderId],
      },
    });

    const confirmationAudit = auditLogs.find(
      (log) =>
        log.action === "CITIZEN_CONFIRMED_GRIEVANCE"
    );

    const workOrderAudit = auditLogs.find(
      (log) =>
        log.action === "MOCK_WORK_ORDER_CREATED"
    );

    if (!confirmationAudit || !workOrderAudit) {
      throw new Error("Lifecycle audit verification failed.");
    }

    console.log("✅ Confirmation audit verified.");
    console.log("✅ Autonomous action audit verified.");

    console.log(
      "\n🎉 FULL GRIEVANCE LIFECYCLE TEST PASSED!"
    );

  } catch (error) {
    console.error("\n❌ Lifecycle Test Failed:", error);
    process.exitCode = 1;

  } finally {
    if (grievanceId) {
      await AuditLog.deleteMany({
        entity_id: {
          $in: [grievanceId, workOrderId].filter(Boolean),
        },
      });

      await WorkOrder.deleteMany({
        grievance_id: grievanceId,
      });

      await Grievance.deleteOne({
        grievance_id: grievanceId,
      });

      console.log("\n🧹 Lifecycle test records cleaned up.");
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
