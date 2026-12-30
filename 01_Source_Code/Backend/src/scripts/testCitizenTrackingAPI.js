
require("dotenv").config();

const crypto = require("crypto");
const mongoose = require("mongoose");

const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const BASE_URL = "http://localhost:5000/api";

const testId = crypto.randomUUID();
const grievanceId = `TEST-TRACKING-${testId}`;
const workOrderId = `TEST-WO-${testId}`;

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
      complaint_text: "Garbage collection has not happened.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: true,
      clarification_required: false,
      status: "ASSIGNED",
      category_id: "C006",
      subcategory: "Missed waste collection",
      priority: "MEDIUM",
      department_id: "D003",
      assigned_department_id: "D003",
      sla_days: 2,
      sla_deadline: new Date(Date.now() + 2 * 86400000),
      resolution_status: "NOT_SUBMITTED",
      broad_location_taluka: "TEST-TALUKA",
      broad_location_locality: "TEST-LOCALITY",
    });

    await WorkOrder.create({
      work_order_id: workOrderId,
      grievance_id: grievanceId,
      department_id: "D003",
      department_name: "Sanitation Department",
      task_description: "Inspect and resolve waste collection complaint.",
      priority: "MEDIUM",
      status: "CREATED",
      is_mock: true,
    });

    await AuditLog.create([
      {
        actor_type: "CITIZEN",
        action: "CITIZEN_CONFIRMED_GRIEVANCE",
        entity_type: "GRIEVANCE",
        entity_id: grievanceId,
        decision_summary: "Citizen confirmed the grievance.",
        action_status: "SUCCESS",
      },
      {
        actor_type: "AI_AGENT",
        action: "MOCK_WORK_ORDER_CREATED",
        entity_type: "WORK_ORDER",
        entity_id: workOrderId,
        decision_summary: "Mock work order created.",
        action_status: "SUCCESS",
        metadata: {
          grievance_id: grievanceId,
          private_test_marker: "MUST_NOT_BE_EXPOSED",
        },
      },
    ]);

    fixtureCreated = true;

    console.log("Tracking test fixtures created.");

    const response = await fetch(
      `${BASE_URL}/grievances/${grievanceId}/track`
    );

    const body = await response.json();

    assert(
      response.status === 200 && body.success === true,
      "Tracking API successfully returns confirmed grievance."
    );

    assert(
      body.tracking.grievance_id === grievanceId,
      "Correct public grievance ID returned."
    );

    assert(
      body.tracking.status === "ASSIGNED",
      "Current grievance status returned."
    );

    assert(
      Array.isArray(body.work_orders) &&
        body.work_orders.length === 1,
      "Associated work order returned."
    );

    assert(
      body.work_orders[0].work_order_id === workOrderId,
      "Work order correctly associated with grievance."
    );

    assert(
      body.work_orders[0].is_mock === true,
      "Mock work order is clearly identified."
    );

    assert(
      Array.isArray(body.timeline) &&
        body.timeline.length === 2,
      "Expected public lifecycle events returned."
    );

    assert(
      body.timeline.some(
        (event) =>
          event.event === "CITIZEN_CONFIRMED_GRIEVANCE"
      ),
      "Citizen confirmation event appears in timeline."
    );

    assert(
      body.timeline.some(
        (event) =>
          event.event === "MOCK_WORK_ORDER_CREATED"
      ),
      "Work order creation event appears in timeline."
    );

    const responseText = JSON.stringify(body);

    assert(
      !responseText.includes("MUST_NOT_BE_EXPOSED"),
      "Private audit metadata is not exposed."
    );

    assert(
      !responseText.includes("private_test_marker"),
      "Internal audit metadata keys are not exposed."
    );

    const invalidResponse = await fetch(
      `${BASE_URL}/grievances/INVALID-TRACKING-ID/track`
    );

    const invalidBody = await invalidResponse.json();

    assert(
      invalidResponse.status === 404 &&
        invalidBody.success === false,
      "Unknown grievance tracking ID returns 404."
    );

    const unconfirmedId = `TEST-UNCONFIRMED-${testId}`;

    await Grievance.create({
      grievance_id: unconfirmedId,
      complaint_text: "Unconfirmed test grievance.",
      language: "English",
      intake_channel: "WEB",
      citizen_confirmed: false,
      clarification_required: false,
      status: "DRAFT",
      broad_location_taluka: "TEST-TALUKA",
      broad_location_locality: "TEST-LOCALITY",
    });

    const unconfirmedResponse = await fetch(
      `${BASE_URL}/grievances/${unconfirmedId}/track`
    );

    assert(
      unconfirmedResponse.status === 404,
      "Unconfirmed draft grievance is not publicly trackable."
    );

    await Grievance.deleteOne({
      grievance_id: unconfirmedId,
    });

    console.log("\nALL CITIZEN TRACKING API TESTS PASSED.");
  } catch (error) {
    console.error("\nCITIZEN TRACKING API TEST FAILED:");
    console.error(error);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState === 1) {
      try {
        if (fixtureCreated) {
          await AuditLog.deleteMany({
            entity_id: {
              $in: [grievanceId, workOrderId],
            },
          });

          await WorkOrder.deleteOne({
            work_order_id: workOrderId,
          });

          await Grievance.deleteOne({
            grievance_id: grievanceId,
          });

          console.log("Tracking test data cleaned up.");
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
