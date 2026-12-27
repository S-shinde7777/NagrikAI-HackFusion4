
require("dotenv").config();

const mongoose = require("mongoose");
const readlineSync = require("readline-sync");

const connectDB = require("../config/db");

const User = require("../models/User");
const Department = require("../models/Department");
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

const {
  getPublicDashboard,
} = require("../controllers/publicDashboardController");

const BASE_URL = "http://localhost:5000";

const getDashboardSnapshot = async () => {
  const req = {};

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

  await getPublicDashboard(req, res);

  if (res.statusCode !== 200 || res.responseData?.success !== true) {
    throw new Error("Public dashboard verification failed.");
  }

  return res.responseData.data;
};

const runTest = async () => {
  let grievanceId = null;
  let workOrderId = null;
  let officerId = null;

  try {
    await connectDB();

    console.log("\n===== FULL GRIEVANCE LIFECYCLE TEST =====\n");

    // Step 1: Admin authentication
    const adminEmail = readlineSync.question("Admin Email: ");

    const adminPassword = readlineSync.question("Admin Password: ", {
      hideEchoBack: true,
    });

    const adminLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
      }),
    });

    const adminData = await adminLogin.json();

    if (!adminLogin.ok || !adminData.success) {
      throw new Error("Admin login failed.");
    }

    const adminToken = adminData.token;

    console.log("PASS: Admin authentication.");

    // Step 2: Capture dashboard baseline
    const dashboardBefore = await getDashboardSnapshot();

    const resolvedCountBefore =
      dashboardBefore.overview.resolved_grievances;

    console.log(
      "Dashboard resolved count before test:",
      resolvedCountBefore
    );

    // Step 3: AI grievance orchestration
    const orchestrationResult = await processGrievanceDraft({
      complaint_text:
        "Garbage collection has not happened in our locality for the last five days.",
      language: "English",
      intake_channel: "WEB",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    grievanceId = orchestrationResult.grievance_id;

    console.log("\nPASS: AI orchestration completed.");
    console.log("Grievance ID:", grievanceId);
    console.log("Initial status:", orchestrationResult.status);

    // Step 4: Verify draft state
    let grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    if (
      !grievance ||
      grievance.status !== "DRAFT" ||
      grievance.citizen_confirmed !== false
    ) {
      throw new Error("Initial draft verification failed.");
    }

    if (grievance.clarification_required === true) {
      throw new Error(
        "Test complaint requires clarification. Lifecycle cannot continue."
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

    console.log("PASS: Draft and AI analysis verified.");

    // Step 5: Citizen confirmation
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

    if (
      confirmRes.statusCode !== 200 ||
      confirmRes.responseData?.success !== true
    ) {
      throw new Error("Citizen confirmation failed.");
    }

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

    console.log("PASS: Citizen confirmation and SUBMITTED state.");

    // Step 6: Autonomous action
    const actionResult = await executeAutonomousAction({
      grievance_id: grievanceId,
      trace_id: orchestrationResult.trace_id,
    });

    workOrderId = actionResult.work_order_id;

    if (
      actionResult.success !== true ||
      actionResult.is_mock !== true ||
      actionResult.external_department_contacted !== false
    ) {
      throw new Error("Autonomous action verification failed.");
    }

    grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    let workOrder = await WorkOrder.findOne({
      work_order_id: workOrderId,
    });

    if (
      !grievance ||
      grievance.status !== "ASSIGNED" ||
      !grievance.assigned_department_id ||
      !grievance.sla_deadline
    ) {
      throw new Error("Grievance assignment verification failed.");
    }

    if (
      !workOrder ||
      workOrder.grievance_id !== grievanceId ||
      workOrder.status !== "CREATED" ||
      workOrder.is_mock !== true
    ) {
      throw new Error("WorkOrder creation verification failed.");
    }

    console.log("PASS: Autonomous mock WorkOrder created.");
    console.log("Department:", workOrder.department_id);
    console.log("SLA deadline:", grievance.sla_deadline);

    // Step 7: Create temporary officer in assigned department
    const department = await Department.findOne({
      department_id: workOrder.department_id,
    });

    if (!department) {
      throw new Error("Assigned department not found.");
    }

    const uniqueId = require("crypto").randomUUID();

    const officerEmail = `lifecycle.${uniqueId}@example.com`;
    const officerPassword = require("crypto")
      .randomBytes(16)
      .toString("hex");

    const createOfficerResponse = await fetch(
      `${BASE_URL}/api/admin/officers`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: "Lifecycle Test Officer",
          email: officerEmail,
          password: officerPassword,
          department_id: department.department_id,
        }),
      }
    );

    const createOfficerData = await createOfficerResponse.json();

    if (!createOfficerResponse.ok || !createOfficerData.success) {
      throw new Error(
        createOfficerData.message || "Temporary officer creation failed."
      );
    }

    officerId = createOfficerData.officer.id;

    console.log("PASS: Temporary department officer created.");

    // Step 8: Officer login
    const officerLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: officerEmail,
        password: officerPassword,
      }),
    });

    const officerData = await officerLogin.json();

    if (!officerLogin.ok || !officerData.success) {
      throw new Error("Officer login failed.");
    }

    const officerToken = officerData.token;

    console.log("PASS: Officer authentication.");

    // Step 9: Officer accepts WorkOrder
    const acceptResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderId)}/accept`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      }
    );

    const acceptData = await acceptResponse.json();

    if (!acceptResponse.ok || !acceptData.success) {
      throw new Error(
        acceptData.message || "WorkOrder acceptance failed."
      );
    }

    workOrder = await WorkOrder.findOne({
      work_order_id: workOrderId,
    });

    if (
      workOrder.status !== "ACCEPTED" ||
      workOrder.assigned_officer !== officerId.toString()
    ) {
      throw new Error("WorkOrder acceptance state is incorrect.");
    }

    console.log("PASS: Officer accepted WorkOrder.");

    // Step 10: Officer starts WorkOrder
    const startResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderId)}/start`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      }
    );

    const startData = await startResponse.json();

    if (!startResponse.ok || !startData.success) {
      throw new Error(
        startData.message || "WorkOrder start failed."
      );
    }

    grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    workOrder = await WorkOrder.findOne({
      work_order_id: workOrderId,
    });

    if (
      workOrder.status !== "IN_PROGRESS" ||
      grievance.status !== "IN_PROGRESS"
    ) {
      throw new Error("WorkOrder start lifecycle verification failed.");
    }

    console.log("PASS: Officer started WorkOrder.");

    // Step 11: Officer submits resolution
    const resolutionText =
      "Garbage collection completed successfully in the assigned locality.";

    const resolutionResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderId)}/submit-resolution`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          resolution_text: resolutionText,
        }),
      }
    );

    const resolutionData = await resolutionResponse.json();

    if (!resolutionResponse.ok || !resolutionData.success) {
      throw new Error(
        resolutionData.message || "Resolution submission failed."
      );
    }

    grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    workOrder = await WorkOrder.findOne({
      work_order_id: workOrderId,
    });

    if (
      workOrder.status !== "COMPLETED" ||
      grievance.status !== "IN_PROGRESS" ||
      grievance.resolution_status !== "PENDING_REVIEW" ||
      grievance.resolution_text !== resolutionText ||
      grievance.resolution_submitted_by !== officerId.toString()
    ) {
      throw new Error("Pending resolution verification failed.");
    }

    if (grievance.resolved_at !== null) {
      throw new Error(
        "Grievance was resolved before admin approval."
      );
    }

    console.log("PASS: Officer submitted resolution for review.");
    console.log("PASS: WorkOrder completed; grievance awaits approval.");

    // Step 12: Admin approves resolution
    const approvalResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(grievanceId)}/approve`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          review_note: "Lifecycle integration test approval.",
        }),
      }
    );

    const approvalData = await approvalResponse.json();

    if (!approvalResponse.ok || !approvalData.success) {
      throw new Error(
        approvalData.message || "Admin resolution approval failed."
      );
    }

    grievance = await Grievance.findOne({
      grievance_id: grievanceId,
    });

    if (
      !grievance ||
      grievance.status !== "RESOLVED" ||
      grievance.resolution_status !== "APPROVED" ||
      !grievance.resolved_at ||
      !grievance.resolution_reviewed_at
    ) {
      throw new Error("Admin approval state verification failed.");
    }

    console.log("PASS: Admin approved the resolution.");
    console.log("PASS: Grievance is RESOLVED.");

    // Step 13: Verify lifecycle audit logs
    const auditLogs = await AuditLog.find({
      entity_id: {
        $in: [grievanceId, workOrderId],
      },
    });

    const expectedActions = [
      "CITIZEN_CONFIRMED_GRIEVANCE",
      "MOCK_WORK_ORDER_CREATED",
      "WORK_ORDER_ACCEPTED",
      "WORK_ORDER_STARTED",
      "RESOLUTION_SUBMITTED_FOR_REVIEW",
      "RESOLUTION_APPROVED",
    ];

    for (const action of expectedActions) {
      if (!auditLogs.some((log) => log.action === action)) {
        throw new Error(`Missing lifecycle audit event: ${action}`);
      }
    }

    console.log("PASS: All six lifecycle audit events verified.");

    // Step 14: Verify public dashboard
    const dashboardAfter = await getDashboardSnapshot();

    const resolvedCountAfter =
      dashboardAfter.overview.resolved_grievances;

    if (resolvedCountAfter !== resolvedCountBefore + 1) {
      throw new Error(
        `Dashboard resolved count mismatch. Expected ${
          resolvedCountBefore + 1
        }, received ${resolvedCountAfter}.`
      );
    }

    console.log("PASS: Public dashboard reflects the resolved grievance.");
    console.log("Resolved count before:", resolvedCountBefore);
    console.log("Resolved count after:", resolvedCountAfter);

    console.log(
      "\n===== FULL GRIEVANCE LIFECYCLE TEST PASSED ====="
    );

  } catch (error) {
    console.error("\nFULL LIFECYCLE TEST FAILED:");
    console.error(error);
    process.exitCode = 1;

  } finally {
    try {
      const entityIds = [grievanceId, workOrderId].filter(Boolean);

      if (entityIds.length > 0 || officerId) {
        await AuditLog.deleteMany({
          $or: [
            { entity_id: { $in: entityIds } },
            ...(officerId
              ? [{ actor_id: officerId.toString() }]
              : []),
          ],
        });
      }

      if (grievanceId) {
        await WorkOrder.deleteMany({
          grievance_id: grievanceId,
        });

        await Grievance.deleteOne({
          grievance_id: grievanceId,
        });
      }

      if (officerId) {
        await User.deleteOne({
          _id: officerId,
        });
      }

      console.log("\nTest records cleaned up.");

    } catch (cleanupError) {
      console.error("Cleanup failed:", cleanupError);
      process.exitCode = 1;
    }

    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

runTest();
