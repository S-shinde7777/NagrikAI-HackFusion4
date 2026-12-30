
require("dotenv").config();

const crypto = require("crypto");
const mongoose = require("mongoose");

const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");

const BASE_URL = "http://localhost:5000/api";

const testId = crypto.randomUUID();
const grievanceId = `TEST-CLARIFICATION-${testId}`;

const originalComplaint =
  "Garbage has not been collected from our residential street for several days.";

const clarificationResponse =
  "The garbage has been accumulating for five days near the main road in our locality.";

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }

  console.log(`PASS: ${message}`);
};

const runTest = async () => {
  let fixtureCreated = false;

  try {
    const mongoUri =
      process.env.MONGODB_URI ||
      process.env.MONGO_URI ||
      process.env.MONGO_URL;

    if (!mongoUri) {
      throw new Error("MongoDB connection URI not found in .env");
    }

    await mongoose.connect(mongoUri);
    console.log("MongoDB connected.");

    await Grievance.create({
      grievance_id: grievanceId,
      complaint_text: originalComplaint,
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: false,
      clarification_required: true,
      clarification_question:
        "Please provide more details about the location and duration.",
      clarification_attempts: 0,
      status: "DRAFT",
      broad_location_taluka: "TEST-TALUKA",
      broad_location_locality: "TEST-LOCALITY",
    });

    fixtureCreated = true;

    console.log("Test grievance created:", grievanceId);

    const response = await fetch(
      `${BASE_URL}/grievances/${grievanceId}/clarification`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clarification_response: clarificationResponse,
        }),
      }
    );

    const body = await response.json();

    console.log("API status:", response.status);
    console.log("API response:", body);

    assert(
      response.status === 200 && body.success === true,
      "Clarification API successfully processed the request."
    );

    assert(
      body.grievance_id === grievanceId,
      "Original grievance ID was preserved."
    );

    assert(
      typeof body.trace_id === "string" && body.trace_id.length > 0,
      "A new trace ID was generated."
    );

    const updatedGrievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    assert(Boolean(updatedGrievance), "Existing grievance still exists.");

    assert(
      updatedGrievance.complaint_text === originalComplaint,
      "Original complaint text was not overwritten."
    );

    assert(
      updatedGrievance.clarification_response === clarificationResponse,
      "Citizen clarification was saved."
    );

    assert(
      updatedGrievance.clarification_attempts === 1,
      "Clarification attempt count incremented exactly once."
    );

    assert(
      updatedGrievance.citizen_confirmed === false,
      "Citizen confirmation remains false."
    );

    assert(
      updatedGrievance.status === "DRAFT",
      "Grievance returned to DRAFT status."
    );

    assert(
      body.status === "DRAFT",
      "API returned the updated DRAFT status."
    );

    const successAudit = await AuditLog.findOne({
      entity_type: "GRIEVANCE",
      entity_id: grievanceId,
      action: "GRIEVANCE_CLARIFICATION_REPROCESSED",
      action_status: "SUCCESS",
    });

    assert(
      Boolean(successAudit),
      "Successful clarification audit record exists."
    );

    console.log("\nALL CLARIFICATION API TESTS PASSED.");
  } catch (error) {
    console.error("\nCLARIFICATION API TEST FAILED:");
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState === 1) {
      try {
        if (fixtureCreated) {
          await AuditLog.deleteMany({
            entity_type: "GRIEVANCE",
            entity_id: grievanceId,
          });

          await Grievance.deleteOne({
            grievance_id: grievanceId,
          });

          console.log("Test data cleaned up.");
        }
      } catch (cleanupError) {
        console.error("Cleanup error:", cleanupError.message);
        process.exitCode = 1;
      }

      await mongoose.connection.close();
    }
  }
};

runTest();
