
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");

const {
  getPublicDashboard,
} = require("../controllers/publicDashboardController");

const testPrefix = `PUBLIC-DASH-${Date.now()}`;

const todayEnd = new Date();
todayEnd.setHours(23, 59, 59, 999);

const testGrievances = [
  {
    grievance_id: `${testPrefix}-OVERDUE`,
    complaint_text: "Test overdue grievance.",
    citizen_confirmed: true,
    status: "SUBMITTED",
    category_id: "TEST-CATEGORY",
    department_id: "TEST-DEPT",
    sla_deadline: new Date(Date.now() - 86400000),
  },
  {
    grievance_id: `${testPrefix}-TODAY`,
    complaint_text: "Test due today grievance.",
    citizen_confirmed: true,
    status: "UNDER_REVIEW",
    category_id: "TEST-CATEGORY",
    department_id: "TEST-DEPT",
    sla_deadline: todayEnd,
  },
  {
    grievance_id: `${testPrefix}-SOON`,
    complaint_text: "Test due soon grievance.",
    citizen_confirmed: true,
    status: "ASSIGNED",
    category_id: "TEST-CATEGORY",
    department_id: "TEST-DEPT",
    sla_deadline: new Date(Date.now() + 86400000),
  },
  {
    grievance_id: `${testPrefix}-WITHIN`,
    complaint_text: "Test within SLA grievance.",
    citizen_confirmed: true,
    status: "IN_PROGRESS",
    category_id: "TEST-CATEGORY",
    department_id: "TEST-DEPT",
    sla_deadline: new Date(Date.now() + 10 * 86400000),
  },
  {
    grievance_id: `${testPrefix}-NO-SLA`,
    complaint_text: "Test missing SLA grievance.",
    citizen_confirmed: true,
    status: "REOPENED",
    category_id: "TEST-CATEGORY",
    department_id: "TEST-DEPT",
    sla_deadline: null,
  },
  {
    grievance_id: `${testPrefix}-RESOLVED`,
    complaint_text: "Test resolved grievance.",
    citizen_confirmed: true,
    status: "RESOLVED",
    category_id: "TEST-CATEGORY",
    department_id: "TEST-DEPT",
  },
  {
    grievance_id: `${testPrefix}-REJECTED`,
    complaint_text: "Test rejected grievance.",
    citizen_confirmed: true,
    status: "REJECTED",
    category_id: "TEST-CATEGORY",
    department_id: "TEST-DEPT",
  },
  {
    grievance_id: `${testPrefix}-DRAFT`,
    complaint_text: "Test draft grievance.",
    citizen_confirmed: true,
    status: "DRAFT",
  },
  {
    grievance_id: `${testPrefix}-UNCONFIRMED`,
    complaint_text: "Test unconfirmed grievance.",
    citizen_confirmed: false,
    status: "SUBMITTED",
  },
  {
    grievance_id: `${testPrefix}-SENSITIVE`,
    complaint_text: "Test sensitive grievance.",
    citizen_confirmed: true,
    status: "SUBMITTED",
    sensitive: true,
  },
  {
    grievance_id: `${testPrefix}-HIDDEN`,
    complaint_text: "Test identity hidden grievance.",
    citizen_confirmed: true,
    status: "SUBMITTED",
    identity_hiding: true,
  },
];

const runTest = async () => {
  try {
    await connectDB();

    console.log("\n===== PUBLIC DASHBOARD TEST =====\n");

    await Grievance.insertMany(testGrievances);

    console.log("PASS: Test grievances created.");

    await WorkOrder.insertMany([
      {
        work_order_id: `${testPrefix}-WO-1`,
        grievance_id: `${testPrefix}-OVERDUE`,
        department_id: "TEST-DEPT",
        department_name: "Test Department",
        task_description: "Eligible test work order.",
        status: "CREATED",
        is_mock: true,
      },
      {
        work_order_id: `${testPrefix}-WO-2`,
        grievance_id: `${testPrefix}-HIDDEN`,
        department_id: "TEST-DEPT",
        department_name: "Test Department",
        task_description: "Hidden test work order.",
        status: "CREATED",
        is_mock: true,
      },
    ]);

    console.log("PASS: Test WorkOrders created.");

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

    const response = res.responseData;

    if (res.statusCode !== 200 || response?.success !== true) {
      throw new Error("Public Dashboard API failed.");
    }

    console.log("PASS: Dashboard controller executed.");

    // 1. Overview counts
    const overview = response.data.overview;

    const expectedOverview = {
      total_grievances: 7,
      pending_grievances: 5,
      resolved_grievances: 1,
      rejected_grievances: 1,
      resolution_rate_percent: 16.67,
    };

    for (const [key, expected] of Object.entries(expectedOverview)) {
      if (overview[key] !== expected) {
        throw new Error(
          `${key}: expected ${expected}, received ${overview[key]}`
        );
      }
    }

    console.log("PASS: Overview and resolution rate.");

    // 2. Category distribution
    const category = response.data.category_distribution.find(
      (item) => item.category_id === "TEST-CATEGORY"
    );

    if (!category || category.count !== 7) {
      throw new Error("Category distribution mismatch.");
    }

    console.log("PASS: Category distribution.");

    // 3. Department workload
    const department = response.data.department_workload.find(
      (item) => item.department_id === "TEST-DEPT"
    );

    if (!department || department.count !== 7) {
      throw new Error("Department workload mismatch.");
    }

    console.log("PASS: Department workload.");

    // 4. SLA summary
    const sla = response.data.sla_summary;

    const expectedSLA = {
      total: 5,
      overdue: 1,
      due_today: 1,
      due_soon: 1,
      within_sla: 1,
      not_available: 1,
    };

    for (const [key, expected] of Object.entries(expectedSLA)) {
      if (sla[key] !== expected) {
        throw new Error(
          `SLA ${key}: expected ${expected}, received ${sla[key]}`
        );
      }
    }

    console.log("PASS: All five SLA states.");

    // 5. WorkOrder eligibility
    if (response.data.work_order_summary.total !== 1) {
      throw new Error("WorkOrder eligibility filter failed.");
    }

    console.log("PASS: WorkOrder eligibility.");

    // 6. Excluded grievance checks
    const serializedResponse = JSON.stringify(response);

    const excludedIds = [
      `${testPrefix}-DRAFT`,
      `${testPrefix}-UNCONFIRMED`,
      `${testPrefix}-SENSITIVE`,
      `${testPrefix}-HIDDEN`,
    ];

    for (const id of excludedIds) {
      if (serializedResponse.includes(id)) {
        throw new Error(`Excluded grievance leaked: ${id}`);
      }
    }

    console.log("PASS: Excluded grievance privacy.");

    // 7. Private field checks
    const forbiddenFields = [
      "complaint_text",
      "grievance_id",
      "resolution_text",
      "broad_location_taluka",
      "broad_location_locality",
      "assigned_officer",
      "ai_summary",
      "category_confidence",
      "identity_hiding",
    ];

    for (const field of forbiddenFields) {
      if (serializedResponse.includes(`"${field}"`)) {
        throw new Error(`Privacy leak detected: ${field}`);
      }
    }

    console.log("PASS: Private field checks.");

    console.log("\n===== PUBLIC DASHBOARD TEST PASSED =====");

  } catch (error) {
    console.error("\nPUBLIC DASHBOARD TEST FAILED:", error);
    process.exitCode = 1;

  } finally {
    try {
      await WorkOrder.deleteMany({
        work_order_id: { $regex: `^${testPrefix}` },
      });

      await Grievance.deleteMany({
        grievance_id: { $regex: `^${testPrefix}` },
      });

      console.log("Test records cleaned up.");
    } catch (cleanupError) {
      console.error("Cleanup failed:", cleanupError);
      process.exitCode = 1;
    }

    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

runTest();
