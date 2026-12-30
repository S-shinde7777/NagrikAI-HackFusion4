
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const {
  processGrievanceDraft,
} = require("../orchestrator/grievanceOrchestrator");

const REQUIRED_EVENTS = [
  "GRIEVANCE_DRAFT_CREATED",
  "INTAKE_ANALYSIS_COMPLETED",
  "CLASSIFICATION_COMPLETED",
  "POLICY_SAFETY_EVALUATED",
  "RAG_ANALYSIS_COMPLETED",
  "DUPLICATE_DETECTION_COMPLETED",
];

const runTest = async () => {
  let grievanceId = null;
  let traceId = null;

  try {
    await connectDB();

    console.log("\n===== AGENT OBSERVABILITY TEST =====\n");

    const result = await processGrievanceDraft({
      complaint_text:
        "Garbage collection has not happened in our locality for five days and waste is accumulating near homes.",
      language: "English",
      intake_channel: "WEB",
      broad_location_taluka: "Observability Test Taluka",
      broad_location_locality: "Observability Test Locality",
    });

    grievanceId = result.grievance_id;
    traceId = result.trace_id;

    if (!grievanceId || !traceId) {
      throw new Error("Grievance ID or trace ID is missing.");
    }

    console.log("Grievance ID:", grievanceId);
    console.log("Trace ID:", traceId);

    // Verify draft safety.
    if (
      result.status !== "DRAFT" ||
      result.citizen_confirmed !== false
    ) {
      throw new Error("Draft safety verification failed.");
    }

    const workOrder = await WorkOrder.findOne({
      grievance_id: grievanceId,
    });

    if (workOrder) {
      throw new Error(
        "A WorkOrder was created before citizen confirmation."
      );
    }

    console.log("PASS: Draft safety and no premature WorkOrder.");

    // Fetch events using the common trace ID.
    const events = await AuditLog.find({
      trace_id: traceId,
    }).sort({ createdAt: 1 });

    if (events.length === 0) {
      throw new Error("No audit events found for trace ID.");
    }

    console.log("\nAudit events found:", events.length);

    const actionNames = events.map((event) => event.action);

    for (const requiredEvent of REQUIRED_EVENTS) {
      if (!actionNames.includes(requiredEvent)) {
        throw new Error(
          `Missing required audit event: ${requiredEvent}`
        );
      }

      console.log(`PASS: ${requiredEvent}`);
    }

    // Verify every event belongs to this grievance.
    for (const event of events) {
      if (event.entity_id !== grievanceId) {
        throw new Error(
          `Incorrect grievance association in event: ${event.action}`
        );
      }

      if (event.trace_id !== traceId) {
        throw new Error(
          `Trace ID mismatch in event: ${event.action}`
        );
      }

      if (!event.decision_summary?.trim()) {
        throw new Error(
          `Missing decision summary: ${event.action}`
        );
      }
    }

    console.log(
      "PASS: All events have matching grievance ID, trace ID and decision summary."
    );

    // Verify AI agent events.
    const agentEvents = events.filter(
      (event) => event.actor_type === "AI_AGENT"
    );

    const expectedAgents = [
      "IntakeAgent",
      "ClassificationAgent",
      "PolicySafetyAgent",
      "RAGAgent",
      "DuplicateDetectionAgent",
    ];

    for (const agentName of expectedAgents) {
      const agentEvent = agentEvents.find(
        (event) => event.agent_name === agentName
      );

      if (!agentEvent) {
        throw new Error(
          `Missing AI agent audit record: ${agentName}`
        );
      }

      if (agentEvent.action_status !== "SUCCESS") {
        throw new Error(
          `Unexpected status for ${agentName}: ${agentEvent.action_status}`
        );
      }

      console.log(`PASS: ${agentName} audit record.`);
    }

    // Validate confidence wherever it is recorded.
    for (const event of agentEvents) {
      if (
        event.confidence !== null &&
        (
          typeof event.confidence !== "number" ||
          event.confidence < 0 ||
          event.confidence > 1
        )
      ) {
        throw new Error(
          `Invalid confidence in ${event.action}.`
        );
      }
    }

    // Validate model metadata for model-backed agents.
    const modelAgents = [
      "IntakeAgent",
      "ClassificationAgent",
      "RAGAgent",
    ];

    for (const agentName of modelAgents) {
      const agentEvent = agentEvents.find(
        (event) => event.agent_name === agentName
      );

      if (!agentEvent.model_name) {
        throw new Error(
          `Missing model name for ${agentName}.`
        );
      }

      console.log(
        `PASS: ${agentName} model recorded: ${agentEvent.model_name}`
      );
    }

    // Verify initial draft audit record.
    const draftEvent = events.find(
      (event) =>
        event.action === "GRIEVANCE_DRAFT_CREATED"
    );

    if (
      !draftEvent ||
      draftEvent.actor_type !== "SYSTEM" ||
      draftEvent.action_status !== "SUCCESS"
    ) {
      throw new Error("Draft creation audit verification failed.");
    }

    console.log(
      "\nPASS: Initial draft creation event verified."
    );

    console.log("\n===== AUDIT TIMELINE =====");

    for (const event of events) {
      console.log({
        action: event.action,
        agent: event.agent_name,
        model: event.model_name,
        confidence: event.confidence,
        status: event.action_status,
        trace_id: event.trace_id,
      });
    }

    console.log("\nALL AGENT OBSERVABILITY CHECKS PASSED!");

  } catch (error) {
    console.error("\nOBSERVABILITY TEST FAILED:", error);
    process.exitCode = 1;

  } finally {
    if (grievanceId) {
      await AuditLog.deleteMany({
        entity_id: grievanceId,
      });

      const workOrders = await WorkOrder.deleteMany({
        grievance_id: grievanceId,
      });

      const grievances = await Grievance.deleteMany({
        grievance_id: grievanceId,
      });

      console.log(
        `\nCleanup: ${grievances.deletedCount} grievances and ${workOrders.deletedCount} work orders removed.`
      );
    }

    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

runTest();
