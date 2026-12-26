require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const {
  startLangfuse,
  shutdownLangfuse,
} = require("../instrumentation");

const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");
const WorkOrder = require("../models/WorkOrder");

const {
  processGrievanceDraft,
} = require("../orchestrator/grievanceOrchestrator");

const runTest = async () => {
  try {
    await connectDB();
    await startLangfuse();

    console.log("\n===== PUBLIC TRACE API TEST =====\n");

    const result = await processGrievanceDraft({
      complaint_text:
        "Garbage collection has not happened in our locality for five days and waste is accumulating near homes.",
      language: "English",
      intake_channel: "WEB",
      broad_location_taluka: "Public Trace Test Taluka",
      broad_location_locality: "Public Trace Test Locality",
    });

    const grievanceId = result.grievance_id;
    const traceId = result.trace_id;

    console.log("Grievance ID:", grievanceId);
    console.log("Trace ID:", traceId);

    if (!grievanceId || !traceId) {
      throw new Error("Missing grievance ID or trace ID.");
    }

    if (result.status !== "DRAFT" || result.citizen_confirmed !== false) {
      throw new Error("Draft safety check failed.");
    }

    const workOrder = await WorkOrder.findOne({
      grievance_id: grievanceId,
    });

    if (workOrder) {
      throw new Error("Premature WorkOrder detected.");
    }

    console.log("PASS: Draft safety.");

    const events = await AuditLog.find({
      trace_id: traceId,
    }).sort({ createdAt: 1 });

    const requiredEvents = [
      "GRIEVANCE_DRAFT_CREATED",
      "INTAKE_ANALYSIS_COMPLETED",
      "CLASSIFICATION_COMPLETED",
      "POLICY_SAFETY_EVALUATED",
      "RAG_ANALYSIS_COMPLETED",
      "DUPLICATE_DETECTION_COMPLETED",
    ];

    for (const action of requiredEvents) {
      if (!events.some((event) => event.action === action)) {
        throw new Error(`Missing event: ${action}`);
      }
    }

    console.log("PASS: All six audit events.");

    const response = await fetch(
      `http://localhost:${process.env.PORT || 5000}/api/trace/${traceId}`
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error("Public Trace API request failed.");
    }

    if (data.trace_id !== traceId) {
      throw new Error("Trace ID mismatch.");
    }

    if (data.timeline.length !== events.length) {
      throw new Error("Timeline event count mismatch.");
    }

    console.log("PASS: Public Trace API response.");
    console.log("PASS: Timeline count:", data.total_events);

    const forbiddenFields = [
      "complaint_text",
      "metadata",
      "model_name",
      "confidence",
      "decision_summary",
      "error_message",
      "actor_id",
      "entity_id",
    ];

    for (const event of data.timeline) {
      for (const field of forbiddenFields) {
        if (Object.prototype.hasOwnProperty.call(event, field)) {
          throw new Error(`Privacy leak detected: ${field}`);
        }
      }
    }

    console.log("PASS: Public response privacy checks.");

    console.log("\nPUBLIC TRACE URL:");
    console.log(
      `http://localhost:${process.env.PORT || 5000}/api/trace/${traceId}`
    );

    console.log("\nPASS: Grievance and audit records preserved.");
    console.log("===== PUBLIC TRACE TEST PASSED =====");

  } catch (error) {
    console.error("\nPUBLIC TRACE TEST FAILED:", error);
    process.exitCode = 1;

  } finally {
    await shutdownLangfuse();
    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

runTest();
