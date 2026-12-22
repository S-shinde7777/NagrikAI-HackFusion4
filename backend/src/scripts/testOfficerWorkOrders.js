require("dotenv").config();

const crypto = require("crypto");
const mongoose = require("mongoose");
const readlineSync = require("readline-sync");

const connectDB = require("../config/db");
const User = require("../models/User");
const Department = require("../models/Department");
const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");
const AuditLog = require("../models/AuditLog");

const BASE_URL = "http://localhost:5000";

const testOfficerWorkOrders = async () => {
  const uniqueId = crypto.randomUUID();

  let testOfficerId = null;
  let testGrievanceIds = [];
  let testWorkOrderIds = [];

  try {
    await connectDB();

    // Step 1: Admin credentials
    const adminEmail = readlineSync.question("Admin Email: ");

    const adminPassword = readlineSync.question("Admin Password: ", {
      hideEchoBack: true,
    });

    // Step 2: Get two different departments
    const departments = await Department.find().limit(2);

    if (departments.length < 2) {
      throw new Error("Two departments are required.");
    }

    const departmentA = departments[0];
    const departmentB = departments[1];

    // Step 3: Admin login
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

    console.log("Admin authentication successful.");

    // Step 4: Create temporary Officer in Department A
    const officerEmail = `queue.test.${uniqueId}@example.com`;
    const officerPassword = crypto.randomBytes(16).toString("hex");

    const createResponse = await fetch(`${BASE_URL}/api/admin/officers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: "Queue Test Officer",
        email: officerEmail,
        password: officerPassword,
        department_id: departmentA.department_id,
      }),
    });

    const createData = await createResponse.json();

    if (!createResponse.ok || !createData.success) {
      throw new Error(createData.message || "Test Officer creation failed.");
    }

    testOfficerId = createData.officer.id;

    console.log("Temporary Officer created.");

    // Step 5: Officer login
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

    console.log("Officer authentication successful.");

    // Step 6: Create synthetic grievance fixtures
    const grievanceA = `TEST-GRV-A-${uniqueId}`;
    const grievanceB = `TEST-GRV-B-${uniqueId}`;

    testGrievanceIds = [grievanceA, grievanceB];

    await Grievance.create([
      {
        grievance_id: grievanceA,
        complaint_text: "Synthetic test grievance for Department A.",
        category_id: "TEST_CATEGORY_A",
        assigned_department_id: departmentA.department_id,
        citizen_confirmed: true,
        human_review_required: false,
        status: "ASSIGNED",
        data_origin: "SYNTHETIC_DEMO",
      },
      {
        grievance_id: grievanceB,
        complaint_text: "Synthetic test grievance for Department B.",
        category_id: "TEST_CATEGORY_B",
        assigned_department_id: departmentB.department_id,
        citizen_confirmed: true,
        human_review_required: false,
        status: "ASSIGNED",
        data_origin: "SYNTHETIC_DEMO",
      },
    ]);

    // Step 7: Create synthetic WorkOrders
    const workOrderA = `TEST-WO-A-${uniqueId}`;
    const workOrderB = `TEST-WO-B-${uniqueId}`;

    testWorkOrderIds = [workOrderA, workOrderB];

    await WorkOrder.create([
      {
        work_order_id: workOrderA,
        grievance_id: grievanceA,
        department_id: departmentA.department_id,
        department_name: departmentA.department_name,
        task_description: "Synthetic Department A test task.",
        status: "CREATED",
        is_mock: true,
      },
      {
        work_order_id: workOrderB,
        grievance_id: grievanceB,
        department_id: departmentB.department_id,
        department_name: departmentB.department_name,
        task_description: "Synthetic Department B test task.",
        status: "CREATED",
        is_mock: true,
      },
    ]);

    console.log("Synthetic test records created.");

    // Step 8: Test Officer department queue
    const queueResponse = await fetch(`${BASE_URL}/api/officer/work-orders`, {
      headers: {
        Authorization: `Bearer ${officerToken}`,
      },
    });

    const queueData = await queueResponse.json();

    if (!queueResponse.ok || !queueData.success) {
      throw new Error("Officer queue API failed.");
    }

    const returnedIds = queueData.work_orders.map((item) => item.work_order_id);

    if (!returnedIds.includes(workOrderA)) {
      throw new Error("Officer cannot see own department WorkOrder.");
    }

    if (returnedIds.includes(workOrderB)) {
      throw new Error("SECURITY FAILURE: Cross-department data exposed.");
    }

    console.log("Department isolation verified.");

    // Step 9: Verify pagination count
    if (queueData.count !== 1 || queueData.pagination.total !== 1) {
      throw new Error("Unexpected queue count or pagination.");
    }

    console.log("Queue pagination verified.");

    // Step 10: Admin must not access Officer endpoint
    const adminQueueResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      },
    );

    if (adminQueueResponse.status !== 403) {
      throw new Error("RBAC failure: Admin accessed Officer endpoint.");
    }

    console.log("Officer RBAC verified (Admin blocked).");

    // Step 11: Unauthenticated request must be rejected
    const publicQueueResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders`,
    );

    if (publicQueueResponse.status !== 401) {
      throw new Error("Unauthenticated request was not blocked.");
    }

    console.log("Authentication requirement verified.");

    // Step 12: Accept Department A WorkOrder
    const acceptResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderA)}/accept`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      },
    );

    const acceptData = await acceptResponse.json();

    if (!acceptResponse.ok || !acceptData.success) {
      throw new Error(acceptData.message || "WorkOrder acceptance failed.");
    }

    if (
      acceptData.work_order.status !== "ACCEPTED" ||
      acceptData.work_order.assigned_officer !== testOfficerId.toString()
    ) {
      throw new Error("WorkOrder acceptance details are incorrect.");
    }

    console.log("WorkOrder accepted and officer assigned.");

    // Step 13: Verify database state
    const acceptedRecord = await WorkOrder.findOne({
      work_order_id: workOrderA,
    });

    if (
      acceptedRecord.status !== "ACCEPTED" ||
      acceptedRecord.assigned_officer !== testOfficerId.toString()
    ) {
      throw new Error("WorkOrder database state is incorrect.");
    }

    const unchangedGrievance = await Grievance.findOne({
      grievance_id: grievanceA,
    });

    if (unchangedGrievance.status !== "ASSIGNED") {
      throw new Error("Grievance status changed unexpectedly.");
    }

    console.log("Database state and grievance lifecycle verified.");

    // Step 14: Another acceptance attempt must be rejected
    const duplicateAcceptResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderA)}/accept`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      },
    );

    const duplicateAcceptData = await duplicateAcceptResponse.json();

    if (duplicateAcceptResponse.status !== 409 || duplicateAcceptData.success) {
      throw new Error("Duplicate WorkOrder acceptance was not blocked.");
    }

    console.log("Duplicate acceptance blocked (409).");

    // Step 15: Verify audit record
    const acceptanceAudit = await AuditLog.findOne({
      actor_id: testOfficerId.toString(),
      action: "WORK_ORDER_ACCEPTED",
      entity_type: "WORK_ORDER",
      entity_id: workOrderA,
    });

    if (!acceptanceAudit) {
      throw new Error("WorkOrder acceptance audit record missing.");
    }

    console.log("WorkOrder acceptance audit verified.");

    // Step 16: Start accepted WorkOrder
    const startResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderA)}/start`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      },
    );

    const startData = await startResponse.json();

    if (!startResponse.ok || !startData.success) {
      throw new Error(startData.message || "WorkOrder start failed.");
    }

    if (startData.work_order.status !== "IN_PROGRESS") {
      throw new Error("WorkOrder did not enter IN_PROGRESS status.");
    }

    console.log("WorkOrder started successfully.");

    // Step 17: Verify database lifecycle updates
    const startedRecord = await WorkOrder.findOne({
      work_order_id: workOrderA,
    });

    const updatedGrievance = await Grievance.findOne({
      grievance_id: grievanceA,
    });

    if (
      startedRecord.status !== "IN_PROGRESS" ||
      updatedGrievance.status !== "IN_PROGRESS"
    ) {
      throw new Error("WorkOrder or Grievance lifecycle update failed.");
    }

    console.log("WorkOrder and Grievance lifecycle verified.");

    // Step 18: Duplicate start must be rejected
    const duplicateStartResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderA)}/start`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      },
    );

    const duplicateStartData = await duplicateStartResponse.json();

    if (duplicateStartResponse.status !== 409 || duplicateStartData.success) {
      throw new Error("Duplicate WorkOrder start was not blocked.");
    }

    console.log("Duplicate start blocked (409).");

    // Step 19: Verify start audit record
    const startAudit = await AuditLog.findOne({
      actor_id: testOfficerId.toString(),
      action: "WORK_ORDER_STARTED",
      entity_type: "WORK_ORDER",
      entity_id: workOrderA,
    });

    if (!startAudit) {
      throw new Error("WorkOrder start audit record missing.");
    }

    console.log("WorkOrder start audit verified.");

    // Step 20: Submit resolution for human review
    const resolutionText =
      "Garbage collection completed successfully in the assigned locality.";

    const resolutionResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderA)}/submit-resolution`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          resolution_text: resolutionText,
        }),
      },
    );

    const resolutionData = await resolutionResponse.json();

    if (!resolutionResponse.ok || !resolutionData.success) {
      throw new Error(
        resolutionData.message || "Resolution submission failed.",
      );
    }

    if (
      resolutionData.resolution.resolution_status !== "PENDING_REVIEW" ||
      resolutionData.resolution.grievance_status !== "IN_PROGRESS" ||
      resolutionData.resolution.work_order_status !== "COMPLETED"
    ) {
      throw new Error("Resolution submission lifecycle is incorrect.");
    }

    console.log("Resolution submitted for human review.");

    // Step 21: Verify database state
    const completedWorkOrder = await WorkOrder.findOne({
      work_order_id: workOrderA,
    });

    const pendingGrievance = await Grievance.findOne({
      grievance_id: grievanceA,
    });

    if (
      completedWorkOrder.status !== "COMPLETED" ||
      completedWorkOrder.completion_note !== resolutionText
    ) {
      throw new Error("WorkOrder completion was not saved correctly.");
    }

    if (
      pendingGrievance.status !== "IN_PROGRESS" ||
      pendingGrievance.resolution_status !== "PENDING_REVIEW" ||
      pendingGrievance.resolution_text !== resolutionText ||
      pendingGrievance.resolution_submitted_by !== testOfficerId.toString() ||
      !pendingGrievance.resolution_submitted_at
    ) {
      throw new Error("Pending resolution database state is incorrect.");
    }

    if (pendingGrievance.resolved_at !== null) {
      throw new Error("Grievance was resolved without human approval.");
    }

    console.log("Pending resolution database state verified.");

    // Step 22: Duplicate resolution submission must be blocked
    const duplicateResolutionResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(workOrderA)}/submit-resolution`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          resolution_text: resolutionText,
        }),
      },
    );

    const duplicateResolutionData = await duplicateResolutionResponse.json();

    if (
      duplicateResolutionResponse.status !== 409 ||
      duplicateResolutionData.success
    ) {
      throw new Error("Duplicate resolution submission was not blocked.");
    }

    console.log("Duplicate resolution submission blocked (409).");

    // Step 23: Verify resolution audit record
    const resolutionAudit = await AuditLog.findOne({
      actor_id: testOfficerId.toString(),
      action: "RESOLUTION_SUBMITTED_FOR_REVIEW",
      entity_type: "GRIEVANCE",
      entity_id: grievanceA,
    });

    if (!resolutionAudit) {
      throw new Error("Resolution submission audit record missing.");
    }

    console.log("Resolution submission audit verified.");

    console.log("\nOFFICER WORK ORDER TEST PASSED!");
  } catch (error) {
    console.error("\nOFFICER WORK ORDER TEST FAILED:");
    console.error(error.message);
  } finally {
    // Cleanup only records created by this test
    try {
      await AuditLog.deleteMany({
        entity_type: "WORK_ORDER",
        entity_id: { $in: testWorkOrderIds },
      });
      await AuditLog.deleteMany({
        entity_type: "GRIEVANCE",
        entity_id: { $in: testGrievanceIds },
      });
      if (testWorkOrderIds.length) {
        await WorkOrder.deleteMany({
          work_order_id: { $in: testWorkOrderIds },
        });
      }

      if (testGrievanceIds.length) {
        await Grievance.deleteMany({
          grievance_id: { $in: testGrievanceIds },
        });
      }

      if (testOfficerId) {
        await AuditLog.deleteMany({
          entity_type: "USER",
          entity_id: testOfficerId.toString(),
        });

        await User.deleteOne({ _id: testOfficerId });
      }

      console.log("Test data cleanup completed.");
    } catch (cleanupError) {
      console.error("Test cleanup failed:", cleanupError.message);
    }

    await mongoose.connection.close();
  }
};

testOfficerWorkOrders();
