require("dotenv").config();

const crypto = require("crypto");
const mongoose = require("mongoose");
const readlineSync = require("readline-sync");

const connectDB = require("../config/db");
const User = require("../models/User");
const Department = require("../models/Department");
const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");
const SLAAlert = require("../models/SLAAlert");

const BASE_URL = "http://localhost:5000";

const testSLAAPI = async () => {
  const uniqueId = crypto.randomUUID();

  let testOfficerId = null;
  let testGrievanceIds = [];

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

    // Step 4: Create temporary Officer
    const officerEmail = `sla.test.${uniqueId}@example.com`;
    const officerPassword = crypto.randomBytes(16).toString("hex");

    const createResponse = await fetch(`${BASE_URL}/api/admin/officers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: "SLA Test Officer",
        email: officerEmail,
        password: officerPassword,
        department_id: departmentA.department_id,
      }),
    });

    const createData = await createResponse.json();

    if (!createResponse.ok || !createData.success) {
      throw new Error(
        createData.message || "Temporary Officer creation failed.",
      );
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

    // Step 6: Prepare synthetic SLA grievances
    const now = new Date();

    const overdueDeadline = new Date(now);
    overdueDeadline.setDate(overdueDeadline.getDate() - 2);

    const dueSoonDeadline = new Date(now);
    dueSoonDeadline.setDate(dueSoonDeadline.getDate() + 1);

    const withinSLADDeadline = new Date(now);
    withinSLADDeadline.setDate(withinSLADDeadline.getDate() + 10);

    const overdueId = `TEST-SLA-OVERDUE-${uniqueId}`;
    const dueSoonId = `TEST-SLA-SOON-${uniqueId}`;
    const withinSLAId = `TEST-SLA-WITHIN-${uniqueId}`;

    testGrievanceIds = [overdueId, dueSoonId, withinSLAId];

    await Grievance.create([
      {
        grievance_id: overdueId,
        complaint_text: "Synthetic overdue SLA test grievance.",
        category_id: "TEST_SLA",
        department_id: departmentA.department_id,
        assigned_department_id: departmentA.department_id,
        priority: "HIGH",
        status: "SUBMITTED",
        citizen_confirmed: true,
        sla_days: 3,
        sla_deadline: overdueDeadline,
        data_origin: "SYNTHETIC_DEMO",
      },
      {
        grievance_id: dueSoonId,
        complaint_text: "Synthetic due soon SLA test grievance.",
        category_id: "TEST_SLA",
        department_id: departmentA.department_id,
        assigned_department_id: departmentA.department_id,
        priority: "MEDIUM",
        status: "SUBMITTED",
        citizen_confirmed: true,
        sla_days: 3,
        sla_deadline: dueSoonDeadline,
        data_origin: "SYNTHETIC_DEMO",
      },
      {
        grievance_id: withinSLAId,
        complaint_text: "Synthetic within SLA test grievance.",
        category_id: "TEST_SLA",
        department_id: departmentB.department_id,
        assigned_department_id: departmentB.department_id,
        priority: "LOW",
        status: "SUBMITTED",
        citizen_confirmed: true,
        sla_days: 15,
        sla_deadline: withinSLADDeadline,
        data_origin: "SYNTHETIC_DEMO",
      },
    ]);

    console.log("Three synthetic SLA grievances created.");

    // Step 7: Officer SLA alerts
    const officerAlertsResponse = await fetch(`${BASE_URL}/api/sla/alerts`, {
      headers: {
        Authorization: `Bearer ${officerToken}`,
      },
    });

    const officerAlertsData = await officerAlertsResponse.json();

    if (!officerAlertsResponse.ok || !officerAlertsData.success) {
      throw new Error(
        officerAlertsData.message || "Officer SLA alerts failed.",
      );
    }

    const officerAlerts = officerAlertsData.data.alerts;

    const officerIds = officerAlerts.map((item) => item.grievance_id);

    if (!officerIds.includes(overdueId) || !officerIds.includes(dueSoonId)) {
      throw new Error("Officer cannot see expected department SLA alerts.");
    }

    if (officerIds.includes(withinSLAId)) {
      throw new Error("SECURITY FAILURE: Cross-department SLA alert exposed.");
    }

    console.log("Officer department isolation verified.");

    // Step 8: Verify SLA statuses
    const overdueAlert = officerAlerts.find(
      (item) => item.grievance_id === overdueId,
    );

    const dueSoonAlert = officerAlerts.find(
      (item) => item.grievance_id === dueSoonId,
    );

    if (
      overdueAlert.status !== "OVERDUE" ||
      dueSoonAlert.status !== "DUE_SOON"
    ) {
      throw new Error("SLA status calculation is incorrect.");
    }

    console.log("OVERDUE status verified.");
    console.log("DUE_SOON status verified.");

    // Step 9: Admin global SLA alerts
    const adminAlertsResponse = await fetch(`${BASE_URL}/api/sla/alerts`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });

    const adminAlertsData = await adminAlertsResponse.json();

    if (!adminAlertsResponse.ok || !adminAlertsData.success) {
      throw new Error("Admin SLA alerts request failed.");
    }

    const adminAlerts = adminAlertsData.data.alerts;

    const adminIds = adminAlerts.map((item) => item.grievance_id);

    for (const id of testGrievanceIds) {
      if (!adminIds.includes(id)) {
        throw new Error(`Admin cannot see expected SLA grievance: ${id}`);
      }
    }

    console.log("Admin global SLA alerts verified.");

    // Step 10: Verify WITHIN_SLA status
    const withinSLAAlert = adminAlerts.find(
      (item) => item.grievance_id === withinSLAId,
    );

    if (withinSLAAlert.status !== "WITHIN_SLA") {
      throw new Error("WITHIN_SLA status calculation is incorrect.");
    }

    console.log("WITHIN_SLA status verified.");

    // Step 11: Admin SLA overview
    const overviewResponse = await fetch(`${BASE_URL}/api/sla/overview`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });

    const overviewData = await overviewResponse.json();

    if (!overviewResponse.ok || !overviewData.success) {
      throw new Error("Admin SLA overview failed.");
    }

    if (
      overviewData.data.overdue < 1 ||
      overviewData.data.due_soon < 1 ||
      overviewData.data.within_sla < 1
    ) {
      throw new Error("SLA overview summary is incorrect.");
    }

    console.log("Admin SLA overview verified.");

    // Step 12: On-demand SLA monitoring
    const monitorResponse = await fetch(`${BASE_URL}/api/sla/monitor`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });

    const monitorData = await monitorResponse.json();

    if (!monitorResponse.ok || !monitorData.success) {
      throw new Error("On-demand SLA monitoring failed.");
    }

    console.log("On-demand SLA monitoring verified.");

        // Step 12A: Verify persistent SLA alert creation
    const overdueGrievance = await Grievance.findOne({
      grievance_id: overdueId,
    });

    const dueSoonGrievance = await Grievance.findOne({
      grievance_id: dueSoonId,
    });

    const persistentAlerts = await SLAAlert.find({
      grievance_id: {
        $in: [
          overdueGrievance._id,
          dueSoonGrievance._id,
        ],
      },
    });

    if (persistentAlerts.length !== 2) {
      throw new Error(
        `Expected 2 persistent SLA alerts, found ${persistentAlerts.length}.`
      );
    }

    console.log("Persistent SLA alert creation verified.");

    // Step 12B: Verify duplicate prevention
    const secondMonitorResponse = await fetch(
      `${BASE_URL}/api/sla/monitor`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      }
    );

    const secondMonitorData = await secondMonitorResponse.json();

    if (!secondMonitorResponse.ok || !secondMonitorData.success) {
      throw new Error("Second SLA monitoring request failed.");
    }

    const alertCountAfterSecondRun = await SLAAlert.countDocuments({
      grievance_id: {
        $in: [
          overdueGrievance._id,
          dueSoonGrievance._id,
        ],
      },
    });

    if (alertCountAfterSecondRun !== 2) {
      throw new Error("Duplicate persistent SLA alerts were created.");
    }

    console.log("Persistent alert duplicate prevention verified.");

    // Step 12C: Verify department-scoped persistent history
    const historyResponse = await fetch(
      `${BASE_URL}/api/sla/alerts/history`,
      {
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      }
    );

    const historyData = await historyResponse.json();

    if (!historyResponse.ok || !historyData.success) {
      throw new Error("Officer SLA alert history request failed.");
    }

    const historyGrievanceIds = historyData.data.alerts.map(
      (alert) => alert.grievance_id.toString()
    );

    if (
      !historyGrievanceIds.includes(overdueGrievance._id.toString()) ||
      !historyGrievanceIds.includes(dueSoonGrievance._id.toString())
    ) {
      throw new Error("Officer cannot see expected persistent alerts.");
    }

    console.log("Persistent SLA history department isolation verified.");


    // Step 12E: Acknowledge overdue alert
    const overduePersistentAlert = persistentAlerts.find(
      (alert) => alert.alert_type === "OVERDUE"
    );

    const acknowledgeResponse = await fetch(
      `${BASE_URL}/api/sla/alerts/${overduePersistentAlert._id}/acknowledge`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    const acknowledgeData = await acknowledgeResponse.json();

    if (!acknowledgeResponse.ok || !acknowledgeData.success) {
      throw new Error(
        acknowledgeData.message || "SLA alert acknowledgment failed."
      );
    }

    if (acknowledgeData.data.status !== "ACKNOWLEDGED") {
      throw new Error("SLA alert was not acknowledged.");
    }

    console.log("SLA alert acknowledgment verified.");

    // Step 12F: Duplicate acknowledgment must be rejected
    const duplicateAcknowledgeResponse = await fetch(
      `${BASE_URL}/api/sla/alerts/${overduePersistentAlert._id}/acknowledge`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (duplicateAcknowledgeResponse.status !== 409) {
      throw new Error("Duplicate acknowledgment was not rejected.");
    }

    console.log("Duplicate acknowledgment protection verified.");

    // Step 12G: Resolve due-soon alert
    const dueSoonPersistentAlert = persistentAlerts.find(
      (alert) => alert.alert_type === "DUE_SOON"
    );

    const resolveResponse = await fetch(
      `${BASE_URL}/api/sla/alerts/${dueSoonPersistentAlert._id}/resolve`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resolution_note: "Synthetic SLA lifecycle integration test resolution.",
        }),
      }
    );

    const resolveData = await resolveResponse.json();

    if (!resolveResponse.ok || !resolveData.success) {
      throw new Error(
        resolveData.message || "SLA alert resolution failed."
      );
    }

    if (resolveData.data.status !== "RESOLVED") {
      throw new Error("SLA alert was not resolved.");
    }

    console.log("SLA alert resolution verified.");

    // Step 12H: Duplicate resolution must be rejected
    const duplicateResolveResponse = await fetch(
      `${BASE_URL}/api/sla/alerts/${dueSoonPersistentAlert._id}/resolve`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${officerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resolution_note: "Duplicate resolution attempt.",
        }),
      }
    );

    if (duplicateResolveResponse.status !== 409) {
      throw new Error("Duplicate resolution was not rejected.");
    }

    console.log("Duplicate resolution protection verified.");

    // Step 12I: Verify lifecycle audit records
    const lifecycleAuditCount = await AuditLog.countDocuments({
      entity_type: "SYSTEM",
      entity_id: {
        $in: [
          overduePersistentAlert._id.toString(),
          dueSoonPersistentAlert._id.toString(),
        ],
      },
      action: {
        $in: [
          "SLA_ALERT_CREATED",
          "SLA_ALERT_ACKNOWLEDGED",
          "SLA_ALERT_RESOLVED",
        ],
      },
    });

    if (lifecycleAuditCount < 4) {
      throw new Error(
        `Expected at least 4 SLA lifecycle audit records, found ${lifecycleAuditCount}.`
      );
    }

    console.log("Persistent SLA lifecycle audit verified.");
    // Step 13: Unauthenticated alerts access
    const publicAlertsResponse = await fetch(`${BASE_URL}/api/sla/alerts`);

    if (publicAlertsResponse.status !== 401) {
      throw new Error("Unauthenticated SLA alerts access was not blocked.");
    }

    console.log("Unauthenticated access blocked.");

    // Step 14: Officer cannot access Admin overview
    const officerOverviewResponse = await fetch(
      `${BASE_URL}/api/sla/overview`,
      {
        headers: {
          Authorization: `Bearer ${officerToken}`,
        },
      },
    );

    if (officerOverviewResponse.status !== 403) {
      throw new Error("RBAC FAILURE: Officer accessed Admin SLA overview.");
    }

    console.log("Admin overview RBAC verified.");

    // Step 15: Officer cannot trigger monitoring
    const officerMonitorResponse = await fetch(`${BASE_URL}/api/sla/monitor`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${officerToken}`,
      },
    });

    if (officerMonitorResponse.status !== 403) {
      throw new Error("RBAC FAILURE: Officer triggered Admin SLA monitoring.");
    }

    console.log("Monitoring RBAC verified.");

    console.log("\nSLA API INTEGRATION TEST PASSED!");
  } catch (error) {
    console.error("\nSLA API TEST FAILED:");
    console.error(error.message);
  } finally {
    // Cleanup only records created by this test
    try {
      if (testGrievanceIds.length) {
        const testGrievances = await Grievance.find({
          grievance_id: { $in: testGrievanceIds },
        }).select("_id");

        const testObjectIds = testGrievances.map((grievance) => grievance._id);

        const testAlerts = await SLAAlert.find({
          grievance_id: { $in: testObjectIds },
        }).select("_id");

        const testAlertIds = testAlerts.map((alert) => alert._id.toString());

        await AuditLog.deleteMany({
          entity_type: "SYSTEM",
          entity_id: { $in: testAlertIds },
        });

        await SLAAlert.deleteMany({
          grievance_id: { $in: testObjectIds },
        });

        await AuditLog.deleteMany({
          entity_type: "GRIEVANCE",
          entity_id: { $in: testGrievanceIds },
        });

        await Grievance.deleteMany({
          grievance_id: { $in: testGrievanceIds },
        });
      }

      if (testOfficerId) {
        await AuditLog.deleteMany({
          entity_type: "USER",
          entity_id: testOfficerId.toString(),
        });

        await User.deleteOne({
          _id: testOfficerId,
        });
      }

      console.log("Test data cleanup completed.");
    } catch (cleanupError) {
      console.error("Test cleanup failed:", cleanupError.message);
    }

    await mongoose.connection.close();
  }
};

testSLAAPI();
