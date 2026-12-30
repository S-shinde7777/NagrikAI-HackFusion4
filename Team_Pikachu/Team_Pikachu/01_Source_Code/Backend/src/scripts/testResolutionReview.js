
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

const testResolutionReview = async () => {
  const uniqueId = crypto.randomUUID();

  let testOfficerIds = [];
  let testGrievanceIds = [];
  let testWorkOrderIds = [];

  try {
    await connectDB();

    // Step 1: Admin credentials
    const adminEmail = readlineSync.question("Admin Email: ");
    const adminPassword = readlineSync.question("Admin Password: ", {
      hideEchoBack: true,
    });

    // Step 2: Get two departments
    const departments = await Department.find().limit(2);

    if (departments.length < 2) {
      throw new Error("Two departments are required.");
    }

    const departmentA = departments[0];
    const departmentB = departments[1];

    // Step 3: Admin login
    const adminLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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

    // Helper: Create temporary officers
    const createOfficer = async (name, departmentId, suffix) => {
      const email = `review.${suffix}.${uniqueId}@example.com`;
      const password = crypto.randomBytes(16).toString("hex");

      const response = await fetch(`${BASE_URL}/api/admin/officers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name,
          email,
          password,
          department_id: departmentId,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || `${name} creation failed.`);
      }

      const officerId = data.officer.id;
      testOfficerIds.push(officerId);

      const login = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const loginData = await login.json();

      if (!login.ok || !loginData.success) {
        throw new Error(`${name} login failed.`);
      }

      return {
        id: officerId.toString(),
        token: loginData.token,
      };
    };

    // Step 4: Create three temporary officers
    const submitter = await createOfficer(
      "Review Test Submitter",
      departmentA.department_id,
      "submitter",
    );

    const reviewer = await createOfficer(
      "Review Test Reviewer",
      departmentA.department_id,
      "reviewer",
    );

    const otherDepartmentOfficer = await createOfficer(
      "Review Test Other Department",
      departmentB.department_id,
      "other",
    );

    console.log("Three temporary officers created and authenticated.");

    // Step 5: Create synthetic pending-resolution fixtures
    const approvalGrievanceId = `TEST-REVIEW-APPROVE-${uniqueId}`;
    const rejectionGrievanceId = `TEST-REVIEW-REJECT-${uniqueId}`;

    const approvalWorkOrderId = `TEST-REVIEW-WO-APPROVE-${uniqueId}`;
    const rejectionWorkOrderId = `TEST-REVIEW-WO-REJECT-${uniqueId}`;

    testGrievanceIds = [approvalGrievanceId, rejectionGrievanceId];
    testWorkOrderIds = [approvalWorkOrderId, rejectionWorkOrderId];

    const createFixture = async (grievanceId, workOrderId, description) => {
      await Grievance.create({
        grievance_id: grievanceId,
        complaint_text: `Synthetic resolution review test: ${description}`,
        category_id: "TEST_CATEGORY",
        assigned_department_id: departmentA.department_id,
        citizen_confirmed: true,
        human_review_required: false,
        sensitive: false,
        identity_hiding: false,
        status: "IN_PROGRESS",
        resolution_status: "PENDING_REVIEW",
        resolution_text: `Synthetic resolution submitted for ${description}.`,
        resolution_submitted_by: submitter.id,
        resolution_submitted_at: new Date(),
        data_origin: "SYNTHETIC_DEMO",
      });

      await WorkOrder.create({
        work_order_id: workOrderId,
        grievance_id: grievanceId,
        department_id: departmentA.department_id,
        department_name: departmentA.department_name,
        assigned_officer: submitter.id,
        task_description: `Synthetic test task: ${description}`,
        priority: "MEDIUM",
        status: "COMPLETED",
        completion_note: `Synthetic resolution submitted for ${description}.`,
        is_mock: true,
      });
    };

    await createFixture(
      approvalGrievanceId,
      approvalWorkOrderId,
      "approval",
    );

    await createFixture(
      rejectionGrievanceId,
      rejectionWorkOrderId,
      "rejection",
    );

    console.log("Synthetic pending-resolution records created.");

    // Step 6: Reviewer pending queue
    const pendingResponse = await fetch(
      `${BASE_URL}/api/resolution-review/pending`,
      {
        headers: {
          Authorization: `Bearer ${reviewer.token}`,
        },
      },
    );

    const pendingData = await pendingResponse.json();

    if (!pendingResponse.ok || !pendingData.success) {
      throw new Error(
        pendingData.message || "Reviewer pending queue failed.",
      );
    }

    const pendingIds = pendingData.pending_resolutions.map(
      (item) => item.grievance_id,
    );

    if (
      !pendingIds.includes(approvalGrievanceId) ||
      !pendingIds.includes(rejectionGrievanceId)
    ) {
      throw new Error("Reviewer cannot see expected pending resolutions.");
    }

    console.log("Reviewer pending queue verified.");

    // Step 7: Other department must not see these resolutions
    const otherQueueResponse = await fetch(
      `${BASE_URL}/api/resolution-review/pending`,
      {
        headers: {
          Authorization: `Bearer ${otherDepartmentOfficer.token}`,
        },
      },
    );

    const otherQueueData = await otherQueueResponse.json();

    if (!otherQueueResponse.ok || !otherQueueData.success) {
      throw new Error("Other department pending queue request failed.");
    }

    const otherIds = otherQueueData.pending_resolutions.map(
      (item) => item.grievance_id,
    );

    if (
      otherIds.includes(approvalGrievanceId) ||
      otherIds.includes(rejectionGrievanceId)
    ) {
      throw new Error("SECURITY FAILURE: Cross-department resolutions exposed.");
    }

    console.log("Pending queue department isolation verified.");

    // Step 8: Admin must see pending resolutions
    const adminQueueResponse = await fetch(
      `${BASE_URL}/api/resolution-review/pending`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      },
    );

    const adminQueueData = await adminQueueResponse.json();

    if (!adminQueueResponse.ok || !adminQueueData.success) {
      throw new Error("Admin pending queue request failed.");
    }

    const adminPendingIds = adminQueueData.pending_resolutions.map(
      (item) => item.grievance_id,
    );

    if (
      !adminPendingIds.includes(approvalGrievanceId) ||
      !adminPendingIds.includes(rejectionGrievanceId)
    ) {
      throw new Error("Admin cannot see all pending resolutions.");
    }

    console.log("Admin global pending queue verified.");

    // Step 9: Unauthenticated access must be blocked
    const publicResponse = await fetch(
      `${BASE_URL}/api/resolution-review/pending`,
    );

    if (publicResponse.status !== 401) {
      throw new Error("Unauthenticated pending queue access was not blocked.");
    }

    console.log("Authentication requirement verified.");

    // Step 10: Submitter must not approve own resolution
    const selfApproveResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(approvalGrievanceId)}/approve`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${submitter.token}`,
        },
      },
    );

    if (selfApproveResponse.status !== 403) {
      throw new Error("Self-approval was not blocked.");
    }

    console.log("Self-approval prevention verified.");

    // Step 11: Cross-department approval must be blocked
    const crossApproveResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(approvalGrievanceId)}/approve`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${otherDepartmentOfficer.token}`,
        },
      },
    );

    if (crossApproveResponse.ok) {
      throw new Error("SECURITY FAILURE: Cross-department approval succeeded.");
    }

    console.log("Cross-department approval blocked.");

    // Step 12: Reviewer approves resolution
    const approveResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(approvalGrievanceId)}/approve`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${reviewer.token}`,
        },
        body: JSON.stringify({
          review_note: "Synthetic test approval.",
        }),
      },
    );

    const approveData = await approveResponse.json();

    if (!approveResponse.ok || !approveData.success) {
      throw new Error(approveData.message || "Resolution approval failed.");
    }

    console.log("Resolution approved by independent reviewer.");

    // Step 13: Verify approval database state
    const approvedGrievance = await Grievance.findOne({
      grievance_id: approvalGrievanceId,
    });

    if (
      approvedGrievance.status !== "RESOLVED" ||
      approvedGrievance.resolution_status !== "APPROVED" ||
      !approvedGrievance.resolved_at ||
      approvedGrievance.resolution_actor !== reviewer.id
    ) {
      throw new Error("Approved grievance database state is incorrect.");
    }

    console.log("Approval database state verified.");

    // Step 14: Duplicate approval must be blocked
    const duplicateApproveResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(approvalGrievanceId)}/approve`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${reviewer.token}`,
        },
      },
    );

    if (duplicateApproveResponse.ok) {
      throw new Error("Duplicate approval was not blocked.");
    }

    console.log("Duplicate approval blocked.");

    // Step 15: Verify approval audit
    const approvalAudit = await AuditLog.findOne({
      actor_id: reviewer.id,
      action: "RESOLUTION_APPROVED",
      entity_type: "GRIEVANCE",
      entity_id: approvalGrievanceId,
    });

    if (!approvalAudit) {
      throw new Error("Resolution approval audit record missing.");
    }

    console.log("Approval audit verified.");

    // Step 16: Submitter must not reject own resolution
    const selfRejectResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(rejectionGrievanceId)}/reject`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${submitter.token}`,
        },
        body: JSON.stringify({
          review_note: "This is a self-rejection test.",
        }),
      },
    );

    if (selfRejectResponse.status !== 403) {
      throw new Error("Self-rejection was not blocked.");
    }

    console.log("Self-rejection prevention verified.");

    // Step 17: Rejection note validation
    const invalidRejectResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(rejectionGrievanceId)}/reject`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${reviewer.token}`,
        },
        body: JSON.stringify({
          review_note: "Bad",
        }),
      },
    );

    if (!invalidRejectResponse.ok === false && invalidRejectResponse.status !== 400) {
      throw new Error("Invalid rejection note was not rejected.");
    }

    if (invalidRejectResponse.status !== 400) {
      throw new Error("Invalid rejection note should return 400.");
    }

    console.log("Rejection note validation verified.");

    // Step 18: Reviewer rejects resolution
    const rejectionNote =
      "The submitted resolution does not provide sufficient completion evidence.";

    const rejectResponse = await fetch(
      `${BASE_URL}/api/resolution-review/${encodeURIComponent(rejectionGrievanceId)}/reject`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${reviewer.token}`,
        },
        body: JSON.stringify({
          review_note: rejectionNote,
        }),
      },
    );

    const rejectData = await rejectResponse.json();

    if (!rejectResponse.ok || !rejectData.success) {
      throw new Error(rejectData.message || "Resolution rejection failed.");
    }

    console.log("Resolution rejected with review note.");

    // Step 19: Verify rejection database state
    const rejectedGrievance = await Grievance.findOne({
      grievance_id: rejectionGrievanceId,
    });

    const reopenedWorkOrder = await WorkOrder.findOne({
      work_order_id: rejectionWorkOrderId,
    });

    if (
      rejectedGrievance.status !== "IN_PROGRESS" ||
      rejectedGrievance.resolution_status !== "REJECTED" ||
      rejectedGrievance.resolved_at !== null ||
      rejectedGrievance.resolution_actor !== null ||
      rejectedGrievance.resolution_review_note !== rejectionNote
    ) {
      throw new Error("Rejected grievance database state is incorrect.");
    }

    if (
      reopenedWorkOrder.status !== "IN_PROGRESS" ||
      reopenedWorkOrder.completion_note !== null
    ) {
      throw new Error("Rejected WorkOrder was not reopened correctly.");
    }

    console.log("Rejection and WorkOrder reopening verified.");

    // Step 20: Verify rejection audit
    const rejectionAudit = await AuditLog.findOne({
      actor_id: reviewer.id,
      action: "RESOLUTION_REJECTED",
      entity_type: "GRIEVANCE",
      entity_id: rejectionGrievanceId,
    });

    if (!rejectionAudit) {
      throw new Error("Resolution rejection audit record missing.");
    }

    console.log("Rejection audit verified.");

    // Step 21: Officer resubmits rejected resolution
    const revisedResolution =
      "The work has now been completed and supporting details have been verified.";

    const resubmitResponse = await fetch(
      `${BASE_URL}/api/officer/work-orders/${encodeURIComponent(rejectionWorkOrderId)}/submit-resolution`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${submitter.token}`,
        },
        body: JSON.stringify({
          resolution_text: revisedResolution,
        }),
      },
    );

    const resubmitData = await resubmitResponse.json();

    if (!resubmitResponse.ok || !resubmitData.success) {
      throw new Error(
        resubmitData.message || "Rejected resolution resubmission failed.",
      );
    }

    console.log("Rejected resolution successfully resubmitted.");

    // Step 22: Verify resubmission database state
    const resubmittedGrievance = await Grievance.findOne({
      grievance_id: rejectionGrievanceId,
    });

    const resubmittedWorkOrder = await WorkOrder.findOne({
      work_order_id: rejectionWorkOrderId,
    });

    if (
      resubmittedGrievance.resolution_status !== "PENDING_REVIEW" ||
      resubmittedGrievance.status !== "IN_PROGRESS" ||
      resubmittedGrievance.resolution_text !== revisedResolution ||
      resubmittedGrievance.resolution_submitted_by !== submitter.id ||
      resubmittedGrievance.resolution_reviewed_at !== null ||
      resubmittedGrievance.resolution_review_note !== null
    ) {
      throw new Error("Resolution resubmission database state is incorrect.");
    }

    if (
      resubmittedWorkOrder.status !== "COMPLETED" ||
      resubmittedWorkOrder.completion_note !== revisedResolution
    ) {
      throw new Error("WorkOrder resubmission state is incorrect.");
    }

    console.log("Resubmission database state verified.");

    // Step 23: Verify resubmission audit
    const resubmissionAudit = await AuditLog.findOne({
      actor_id: submitter.id,
      action: "RESOLUTION_SUBMITTED_FOR_REVIEW",
      entity_type: "GRIEVANCE",
      entity_id: rejectionGrievanceId,
    });

    if (!resubmissionAudit) {
      throw new Error("Resolution resubmission audit record missing.");
    }

    console.log("Resubmission audit verified.");

    console.log("\nRESOLUTION REVIEW TEST PASSED!");
  } catch (error) {
    console.error("\nRESOLUTION REVIEW TEST FAILED:");
    console.error(error.message);
  } finally {
    // Cleanup only records created by this test
    try {
      if (testWorkOrderIds.length) {
        await AuditLog.deleteMany({
          entity_type: "WORK_ORDER",
          entity_id: { $in: testWorkOrderIds },
        });

        await WorkOrder.deleteMany({
          work_order_id: { $in: testWorkOrderIds },
        });
      }

      if (testGrievanceIds.length) {
        await AuditLog.deleteMany({
          entity_type: "GRIEVANCE",
          entity_id: { $in: testGrievanceIds },
        });

        await Grievance.deleteMany({
          grievance_id: { $in: testGrievanceIds },
        });
      }

      if (testOfficerIds.length) {
        await AuditLog.deleteMany({
          entity_type: "USER",
          entity_id: { $in: testOfficerIds.map(String) },
        });

        await User.deleteMany({
          _id: { $in: testOfficerIds },
        });
      }

      console.log("Test data cleanup completed.");
    } catch (cleanupError) {
      console.error("Test cleanup failed:", cleanupError.message);
    }

    await mongoose.connection.close();
  }
};

testResolutionReview();
