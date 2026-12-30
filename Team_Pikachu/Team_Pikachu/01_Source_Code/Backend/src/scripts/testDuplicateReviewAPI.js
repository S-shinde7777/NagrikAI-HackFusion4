
require("dotenv").config();

const crypto = require("crypto");
const readlineSync = require("readline-sync");
const mongoose = require("mongoose");

const connectDB = require("../config/db");
const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");

const BASE_URL = "http://localhost:5000";

const runTest = async () => {
  const adminEmail = readlineSync.question("Admin email: ");
  const adminPassword = readlineSync.question("Admin password: ", {
    hideEchoBack: true,
  });

  const groupIds = [
    `TEST-DUP-${crypto.randomUUID()}`,
    `TEST-DUP-${crypto.randomUUID()}`,
  ];

  const grievanceIds = [
    `TEST-GRV-${crypto.randomUUID()}`,
    `TEST-GRV-${crypto.randomUUID()}`,
    `TEST-GRV-${crypto.randomUUID()}`,
    `TEST-GRV-${crypto.randomUUID()}`,
  ];

  try {
    await connectDB();

    console.log("\nTesting Admin Duplicate Review API...\n");

    // Step 1: Admin login
    const loginResponse = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
      }),
    });

    const loginData = await loginResponse.json();

    if (!loginResponse.ok || !loginData.success || !loginData.token) {
      throw new Error("Admin login failed.");
    }

    const adminToken = loginData.token;

    console.log("Admin authentication successful.");

    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    };

    // Step 2: Create two pending duplicate groups
    const testGrievances = [
      {
        grievance_id: grievanceIds[0],
        complaint_text: "Synthetic test grievance one.",
        duplicate_group_id: groupIds[0],
        duplicate_review_status: "PENDING_REVIEW",
      },
      {
        grievance_id: grievanceIds[1],
        complaint_text: "Synthetic test grievance two.",
        duplicate_group_id: groupIds[0],
        duplicate_review_status: "PENDING_REVIEW",
      },
      {
        grievance_id: grievanceIds[2],
        complaint_text: "Synthetic protected test grievance three.",
        duplicate_group_id: groupIds[1],
        duplicate_review_status: "PENDING_REVIEW",
        sensitive: true,
      },
      {
        grievance_id: grievanceIds[3],
        complaint_text: "Synthetic protected test grievance four.",
        duplicate_group_id: groupIds[1],
        duplicate_review_status: "PENDING_REVIEW",
        identity_hiding: true,
      },
    ].map((item) => ({
      ...item,
      language: "English",
      intake_channel: "WEB",
      category_id: "C006",
      status: "SUBMITTED",
      human_review_required: true,
      human_review_reason: "POSSIBLE_DUPLICATES_REQUIRE_REVIEW",
      broad_location_taluka: "Test Taluka",
      broad_location_locality: "Test Locality",
      data_origin: "SYNTHETIC_DEMO",
    }));

    await Grievance.insertMany(testGrievances);

    console.log("Two synthetic duplicate groups created.");

    // Step 3: Verify unauthenticated access is blocked
    const unauthorizedResponse = await fetch(
      `${BASE_URL}/api/admin/duplicate-groups`,
    );

    if (unauthorizedResponse.status !== 401) {
      throw new Error("Unauthenticated Admin API access was not blocked.");
    }

    console.log("Unauthenticated access blocked.");

    // Step 4: Admin lists pending groups
    const listResponse = await fetch(
      `${BASE_URL}/api/admin/duplicate-groups?page=1&limit=10`,
      { headers: adminHeaders },
    );

    const listData = await listResponse.json();

    if (!listResponse.ok || !listData.success) {
      throw new Error("Admin duplicate group listing failed.");
    }

    for (const groupId of groupIds) {
      const group = listData.groups.find(
        (item) => item.duplicate_group_id === groupId,
      );

      if (!group || group.member_count !== 2) {
        throw new Error(`Group listing failed for ${groupId}.`);
      }
    }

    console.log("Admin can list both pending groups.");

    // Step 5: Verify response does not expose complaint text or PII
    const forbiddenFields = [
      "complaint_text",
      "ai_summary",
      "name",
      "email",
      "phone",
      "resolution_text",
    ];

    for (const group of listData.groups.filter((item) =>
      groupIds.includes(item.duplicate_group_id),
    )) {
      for (const member of group.members) {
        for (const field of forbiddenFields) {
          if (Object.prototype.hasOwnProperty.call(member, field)) {
            throw new Error(`Privacy failure: ${field} exposed.`);
          }
        }
      }
    }

    console.log("Duplicate list privacy verified.");

    // Step 6: Confirm normal duplicate group
    const confirmResponse = await fetch(
      `${BASE_URL}/api/admin/duplicate-groups/${groupIds[0]}/review`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({
          decision: "CONFIRMED",
          review_note: "Synthetic integration test confirmation.",
        }),
      },
    );

    const confirmData = await confirmResponse.json();

    if (
      !confirmResponse.ok ||
      !confirmData.success ||
      confirmData.reviewed_count !== 2
    ) {
      throw new Error("Duplicate group confirmation failed.");
    }

    console.log("Normal duplicate group confirmed.");

    // Step 7: Verify normal group database state
    const confirmedMembers = await Grievance.find({
      duplicate_group_id: groupIds[0],
    }).lean();

    if (
      confirmedMembers.length !== 2 ||
      confirmedMembers.some(
        (member) =>
          member.duplicate_review_status !== "CONFIRMED" ||
          member.human_review_required !== false ||
          member.human_review_reason !== null,
      )
    ) {
      throw new Error("Confirmed group database state is incorrect.");
    }

    console.log("Confirmed group database state verified.");

    // Step 8: Reject protected duplicate group
    const rejectResponse = await fetch(
      `${BASE_URL}/api/admin/duplicate-groups/${groupIds[1]}/review`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({
          decision: "REJECTED",
          review_note: "Synthetic integration test rejection.",
        }),
      },
    );

    const rejectData = await rejectResponse.json();

    if (
      !rejectResponse.ok ||
      !rejectData.success ||
      rejectData.reviewed_count !== 2
    ) {
      throw new Error("Protected duplicate group rejection failed.");
    }

    console.log("Protected duplicate group rejected.");

    // Step 9: Verify protected records retain human review
    const protectedMembers = await Grievance.find({
      duplicate_group_id: groupIds[1],
    }).lean();

    if (
      protectedMembers.length !== 2 ||
      protectedMembers.some(
        (member) =>
          member.duplicate_review_status !== "REJECTED" ||
          member.human_review_required !== true,
      )
    ) {
      throw new Error(
        "Safety failure: Protected grievance lost human review.",
      );
    }

    console.log("Protected grievance human review preserved.");

    // Step 10: Already reviewed group must return 409
    const repeatedResponse = await fetch(
      `${BASE_URL}/api/admin/duplicate-groups/${groupIds[0]}/review`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({
          decision: "REJECTED",
        }),
      },
    );

    if (repeatedResponse.status !== 409) {
      throw new Error("Already-reviewed group was not blocked with 409.");
    }

    console.log("Repeated review correctly blocked (409).");

    // Step 11: Invalid decision must return 400
    const invalidResponse = await fetch(
      `${BASE_URL}/api/admin/duplicate-groups/${groupIds[0]}/review`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({
          decision: "MERGED",
        }),
      },
    );

    if (invalidResponse.status !== 400) {
      throw new Error("Invalid review decision was not rejected.");
    }

    console.log("Invalid decision correctly rejected (400).");

    // Step 12: Verify audit logs
    const auditRecords = await AuditLog.find({
      entity_id: { $in: groupIds },
    }).lean();

    const confirmedAudit = auditRecords.find(
      (record) => record.action === "DUPLICATE_GROUP_CONFIRMED",
    );

    const rejectedAudit = auditRecords.find(
      (record) => record.action === "DUPLICATE_GROUP_REJECTED",
    );

    if (!confirmedAudit || !rejectedAudit) {
      throw new Error("Duplicate review audit records are missing.");
    }

    if (
      confirmedAudit.actor_type !== "ADMIN" ||
      rejectedAudit.actor_type !== "ADMIN"
    ) {
      throw new Error("Duplicate review audit actor is incorrect.");
    }

    console.log("Admin audit records verified.");

    console.log("\nAll Duplicate Review API tests passed!");
  } catch (error) {
    console.error("\nTest failed:", error);
    process.exitCode = 1;
  } finally {
    // Clean up only records created by this test
    try {
      await AuditLog.deleteMany({
        entity_id: { $in: groupIds },
      });

      await Grievance.deleteMany({
        grievance_id: { $in: grievanceIds },
      });

      console.log("\nTest records cleaned up.");
    } catch (cleanupError) {
      console.error("Test cleanup failed:", cleanupError);
      process.exitCode = 1;
    }

    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

runTest();
