
require("dotenv").config();

const assert = require("assert/strict");
const crypto = require("crypto");
const mongoose = require("mongoose");
const readlineSync = require("readline-sync");

const connectDB = require("../config/db");
const Department = require("../models/Department");
const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");
const User = require("../models/User");

const BASE_URL = "http://localhost:5000";

const runTest = async () => {
  const uniqueId = crypto.randomUUID();
  const traceId = `PREDICTIVE-TEST-${uniqueId}`;
  const taluka = `Predictive-Test-${uniqueId}`;

  const testIds = [];
  let testOfficerId = null;
  let connected = false;

  try {
    await connectDB();
    connected = true;

    // 1. Admin authentication
    const adminEmail = readlineSync.question("Admin Email: ");
    const adminPassword = readlineSync.question(
      "Admin Password: ",
      { hideEchoBack: true }
    );

    const adminLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
      }),
    });

    const adminData = await adminLogin.json();

    assert.equal(adminLogin.status, 200, "Admin login failed.");
    assert.ok(adminData.success && adminData.token);

    const adminToken = adminData.token;

    console.log("Admin authentication successful.");

    // 2. Create temporary Officer
    const departments = await Department.find().limit(1);

    assert.ok(departments.length > 0, "Department required.");

    const officerEmail = `predictive.test.${uniqueId}@example.com`;
    const officerPassword = crypto.randomBytes(16).toString("hex");

    const createOfficerResponse = await fetch(
      `${BASE_URL}/api/admin/officers`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: "Predictive Test Officer",
          email: officerEmail,
          password: officerPassword,
          department_id: departments[0].department_id,
        }),
      }
    );

    const officerResult = await createOfficerResponse.json();

    assert.equal(
      createOfficerResponse.status,
      201,
      JSON.stringify(officerResult)
    );
    assert.ok(officerResult.success);

    testOfficerId = officerResult.officer.id;

    const officerLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: officerEmail,
        password: officerPassword,
      }),
    });

    const officerData = await officerLogin.json();

    assert.equal(officerLogin.status, 200);
    assert.ok(officerData.success && officerData.token);

    const officerToken = officerData.token;

    console.log("Temporary Officer authentication successful.");

    // 3. Create synthetic grievances
    const now = new Date();

    const testCases = [
      { label: "OVERDUE", days: -3, priority: "HIGH" },
      { label: "DUE_TODAY", days: 0, priority: "MEDIUM" },
      { label: "DUE_SOON", days: 2, priority: "URGENT" },
    ];

    const syntheticRecords = testCases.map((item) => {
      const deadline = new Date(now);
      deadline.setDate(deadline.getDate() + item.days);

      const id = `TEST-PRED-${item.label}-${uniqueId}`;
      testIds.push(id);

      return {
        grievance_id: id,
        complaint_text: `Synthetic predictive test ${item.label}.`,
        category_id: "C006",
        broad_location_taluka: taluka,
        broad_location_locality: "Predictive Test Locality",
        priority: item.priority,
        status: "SUBMITTED",
        citizen_confirmed: true,
        sla_deadline: deadline,
        sensitive: false,
        identity_hiding: false,
        data_origin: "SYNTHETIC_DEMO",
      };
    });

    await Grievance.create(syntheticRecords);

    console.log("Three synthetic grievances created.");

    // Snapshot before API call
    const beforeRecords = await Grievance.find({
      grievance_id: { $in: testIds },
    }).lean();

    // 4. Unauthenticated access must be blocked
    const unauthResponse = await fetch(
      `${BASE_URL}/api/sla/predictive-analysis`
    );

    assert.equal(unauthResponse.status, 401);

    console.log("Unauthenticated access blocked.");

    // 5. Officer access must be blocked
    const officerAccessResponse = await fetch(
      `${BASE_URL}/api/sla/predictive-analysis`,
      {
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      }
    );

    assert.equal(officerAccessResponse.status, 403);

    console.log("Officer RBAC restriction verified.");

    // 6. Admin predictive API
    const response = await fetch(
      `${BASE_URL}/api/sla/predictive-analysis`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "x-trace-id": traceId,
        },
      }
    );

    const result = await response.json();

    assert.equal(
      response.status,
      200,
      `Predictive API failed: ${JSON.stringify(result)}`
    );

    assert.ok(result.success);
    assert.ok(result.data);

    const data = result.data;

    assert.equal(data.agent_name, "PredictiveIntelligenceAgent");
    assert.equal(data.analysis_window_days, 30);
    assert.ok(data.generated_at);
    assert.ok(data.model);

    console.log("Predictive API response verified.");

    // 7. Risk calculations
    const testAlerts = data.risk_alerts.filter((item) =>
      testIds.includes(item.grievance_id)
    );

    assert.equal(testAlerts.length, 3);

    const findAlert = (label) =>
      testAlerts.find((item) =>
        item.grievance_id.includes(label)
      );

    const overdue = findAlert("OVERDUE");
    const dueToday = findAlert("DUE_TODAY");
    const dueSoon = findAlert("DUE_SOON");

    assert.equal(overdue.sla_status, "OVERDUE");
    assert.equal(overdue.risk_score, 100);
    assert.equal(overdue.risk_level, "CRITICAL");

    assert.equal(dueToday.sla_status, "DUE_TODAY");
    assert.equal(dueToday.risk_score, 90);
    assert.equal(dueToday.risk_level, "CRITICAL");

    assert.equal(dueSoon.sla_status, "DUE_SOON");
    assert.equal(dueSoon.risk_score, 90);
    assert.equal(dueSoon.risk_level, "CRITICAL");

    console.log("OVERDUE risk calculation verified.");
    console.log("DUE_TODAY risk calculation verified.");
    console.log("DUE_SOON risk calculation verified.");

    // 8. Recurring pattern detection
    const pattern = data.recurring_patterns.find(
      (item) =>
        item.category_id === "C006" &&
        item.broad_location_taluka === taluka
    );

    assert.ok(pattern, "Synthetic recurring pattern not found.");
    assert.ok(pattern.complaint_count >= 3);

    console.log("Recurring category-location pattern verified.");

    // 9. AI output structure
    const insights = data.intelligence_insights;

    assert.equal(typeof insights.summary, "string");
    assert.ok(Array.isArray(insights.recommendations));
    assert.ok(Array.isArray(insights.limitations));

    console.log("AI intelligence output structure verified.");

    // 10. Audit log verification
    const audit = await AuditLog.findOne({
      trace_id: traceId,
      action: "PREDICTIVE_INTELLIGENCE_ANALYZED",
    }).lean();

    assert.ok(audit, "Predictive audit event not found.");
    assert.equal(audit.actor_type, "AI_AGENT");
    assert.equal(audit.agent_name, "PredictiveIntelligenceAgent");
    assert.ok(audit.model_name);

    assert.equal(
      audit.metadata.recurring_pattern_count,
      data.risk_summary.recurring_pattern_count
    );

    console.log("Predictive intelligence audit verified.");

    // 11. Verify no grievance mutations
    const afterRecords = await Grievance.find({
      grievance_id: { $in: testIds },
    }).lean();

    assert.equal(afterRecords.length, beforeRecords.length);

    for (const before of beforeRecords) {
      const after = afterRecords.find(
        (item) => item.grievance_id === before.grievance_id
      );

      assert.ok(after);
      assert.equal(after.status, before.status);
      assert.equal(after.priority, before.priority);
      assert.equal(
        after.citizen_confirmed,
        before.citizen_confirmed
      );

      assert.equal(
        new Date(after.sla_deadline).getTime(),
        new Date(before.sla_deadline).getTime()
      );
    }

    console.log("Grievance data integrity verified.");

    console.log("\nPREDICTIVE INTELLIGENCE API TEST PASSED!");
  } catch (error) {
    console.error("\nPREDICTIVE API TEST FAILED:", error);
    process.exitCode = 1;
  } finally {
    if (connected) {
      try {
        if (testIds.length > 0) {
          await Grievance.deleteMany({
            grievance_id: { $in: testIds },
          });
        }

        await AuditLog.deleteMany({
          trace_id: traceId,
        });

        if (testOfficerId) {
          await User.deleteOne({
            _id: testOfficerId,
          });
        }

        console.log("Test data cleanup completed.");
      } catch (cleanupError) {
        console.error("Cleanup error:", cleanupError);
        process.exitCode = 1;
      }

      await mongoose.disconnect();
      console.log("MongoDB connection closed.");
    }
  }
};

runTest();
