require("dotenv").config();

const crypto = require("crypto");
const mongoose = require("mongoose");
const readlineSync = require("readline-sync");

const connectDB = require("../config/db");
const User = require("../models/User");
const Department = require("../models/Department");
const AuditLog = require("../models/AuditLog");

const BASE_URL = "http://localhost:5000";

const testOfficerCreation = async () => {
  let testOfficerId = null;

  try {
    await connectDB();

    // Step 1: Get Admin credentials
    const adminEmail = readlineSync.question("Admin Email: ");

    const adminPassword = readlineSync.question("Admin Password: ", {
      hideEchoBack: true,
    });

    // Step 2: Get a valid department
    const department = await Department.findOne();

    if (!department) {
      throw new Error("No department found in database.");
    }

    console.log("\nTest Department:", department.department_name);

    // Step 3: Admin login
    const loginResponse = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
      }),
    });

    const loginData = await loginResponse.json();

    if (!loginResponse.ok || !loginData.success) {
      throw new Error("Admin login failed.");
    }

    const adminToken = loginData.token;

    console.log("✅ Admin authentication successful.");

    // Step 4: Generate temporary test account details
    const uniqueId = crypto.randomUUID();

    const officerEmail = `test.officer.${uniqueId}@example.com`;
    const officerPassword = crypto.randomBytes(16).toString("hex");

    // Step 5: Create Officer through Admin API
    const createResponse = await fetch(`${BASE_URL}/api/admin/officers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: "Test Officer",
        email: officerEmail,
        password: officerPassword,
        department_id: department.department_id,
      }),
    });

    const createData = await createResponse.json();

    console.log("\nOfficer Creation Status:", createResponse.status);

    if (!createResponse.ok || !createData.success) {
      throw new Error(createData.message || "Officer creation failed.");
    }

    testOfficerId = createData.officer.id;

    console.log("✅ Officer account created.");
    console.log("Officer Role:", createData.officer.role);
    console.log("Department:", createData.officer.department_name);

    // Step 6: Verify Officer login
    const officerLoginResponse = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: officerEmail,
        password: officerPassword,
      }),
    });

    const officerLoginData = await officerLoginResponse.json();

    if (
      !officerLoginResponse.ok ||
      !officerLoginData.success ||
      officerLoginData.user.role !== "OFFICER"
    ) {
      throw new Error("Officer login verification failed.");
    }

    console.log("✅ Officer login successful.");
    console.log("Officer JWT generated successfully.");

    // Test Officer department reassignment
    const alternateDepartment = await Department.findOne({
      department_id: { $ne: department.department_id },
    });

    if (!alternateDepartment) {
      throw new Error("Second department not found for testing.");
    }

    const reassignResponse = await fetch(
      `${BASE_URL}/api/admin/officers/${testOfficerId}/department`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          department_id: alternateDepartment.department_id,
        }),
      },
    );

    const reassignData = await reassignResponse.json();

    if (
      !reassignResponse.ok ||
      reassignData.officer.department_id !== alternateDepartment.department_id
    ) {
      throw new Error("Department reassignment failed.");
    }

    console.log("✅ Officer department reassigned.");
    console.log("New Department:", reassignData.officer.department_name);

    // Verify invalid department is rejected
    const invalidDepartmentResponse = await fetch(
      `${BASE_URL}/api/admin/officers/${testOfficerId}/department`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          department_id: "INVALID_DEPARTMENT",
        }),
      },
    );

    if (invalidDepartmentResponse.status !== 404) {
      throw new Error("Invalid department ID was not rejected.");
    }

    console.log("✅ Invalid department ID rejected (404).");

    // Restore original department for remaining tests
    const restoreResponse = await fetch(
      `${BASE_URL}/api/admin/officers/${testOfficerId}/department`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          department_id: department.department_id,
        }),
      },
    );

    if (!restoreResponse.ok) {
      throw new Error("Could not restore original department.");
    }

    console.log("✅ Original department restored.");

    // Test Officer deactivation
    const deactivateResponse = await fetch(
      `${BASE_URL}/api/admin/officers/${testOfficerId}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          is_active: false,
        }),
      },
    );

    const deactivateData = await deactivateResponse.json();

    if (!deactivateResponse.ok || deactivateData.officer.is_active !== false) {
      throw new Error("Officer deactivation failed.");
    }

    console.log("✅ Officer account deactivated.");

    // Verify deactivated Officer cannot login
    const blockedLoginResponse = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: officerEmail,
        password: officerPassword,
      }),
    });

    if (blockedLoginResponse.status !== 403) {
      throw new Error("Deactivated Officer login was not blocked.");
    }

    console.log("✅ Deactivated Officer login blocked (403).");

    // Reactivate Officer account
    const activateResponse = await fetch(
      `${BASE_URL}/api/admin/officers/${testOfficerId}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          is_active: true,
        }),
      },
    );

    const activateData = await activateResponse.json();

    if (!activateResponse.ok || activateData.officer.is_active !== true) {
      throw new Error("Officer reactivation failed.");
    }

    console.log("✅ Officer account reactivated.");

    // Verify Officer can login again
    const reactivatedLoginResponse = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: officerEmail,
        password: officerPassword,
      }),
    });

    if (!reactivatedLoginResponse.ok) {
      throw new Error("Reactivated Officer login failed.");
    }

    console.log("✅ Reactivated Officer login successful.");

    // Step 7: Verify Officer cannot access Admin API
    const unauthorizedResponse = await fetch(`${BASE_URL}/api/admin/officers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${officerLoginData.token}`,
      },
      body: JSON.stringify({
        name: "Unauthorized Test",
        email: "unauthorized@example.com",
        password: "TestPassword123!",
        department_id: department.department_id,
      }),
    });

    const unauthorizedData = await unauthorizedResponse.json();

    if (unauthorizedResponse.status !== 403) {
      throw new Error("RBAC failed: Officer accessed an Admin-only API.");
    }

    console.log("✅ RBAC verified: Officer access denied (403).");

    // Step 8: Admin can list Officers
    const listResponse = await fetch(`${BASE_URL}/api/admin/officers`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });

    const listData = await listResponse.json();

    if (!listResponse.ok || !listData.success) {
      throw new Error("Admin could not fetch Officer list.");
    }

    const createdOfficer = listData.officers.find(
      (officer) =>
        officer.id === testOfficerId || officer._id === testOfficerId,
    );

    if (!createdOfficer) {
      throw new Error("New Officer missing from Admin list.");
    }

    if ("password" in createdOfficer) {
      throw new Error("Security error: Password exposed in Officer list.");
    }

    console.log("✅ Admin can view Officer list.");
    console.log("Total Officers:", listData.count);
    console.log("✅ Officer password is not exposed.");

    // Step 9: Officer cannot list other Officers
    const officerListResponse = await fetch(`${BASE_URL}/api/admin/officers`, {
      headers: {
        Authorization: `Bearer ${officerLoginData.token}`,
      },
    });

    if (officerListResponse.status !== 403) {
      throw new Error("RBAC failed: Officer accessed Officer list.");
    }

    console.log("✅ Officer cannot access Admin Officer list (403).");

    // Step 10: Verify database record

    const savedOfficer = await User.findById(testOfficerId);

    if (
      !savedOfficer ||
      savedOfficer.role !== "OFFICER" ||
      savedOfficer.department_id !== department.department_id
    ) {
      throw new Error("Officer database verification failed.");
    }

    console.log("✅ Officer database record verified.");

    // Verify Admin audit records
    const auditRecords = await AuditLog.find({
      entity_type: "USER",
      entity_id: testOfficerId,
    });

    const requiredActions = [
      "OFFICER_CREATED",
      "OFFICER_DEACTIVATED",
      "OFFICER_ACTIVATED",
      "OFFICER_DEPARTMENT_REASSIGNED",
    ];

    const recordedActions = auditRecords.map((record) => record.action);

    const missingActions = requiredActions.filter(
      (action) => !recordedActions.includes(action),
    );

    if (missingActions.length > 0) {
      throw new Error(`Missing audit actions: ${missingActions.join(", ")}`);
    }

    const invalidActor = auditRecords.some(
      (record) =>
        record.actor_type !== "ADMIN" || record.actor_id !== loginData.user.id,
    );

    if (invalidActor) {
      throw new Error("Audit actor verification failed.");
    }

    const passwordLeak = auditRecords.some((record) =>
      JSON.stringify(record.metadata).includes(officerPassword),
    );

    if (passwordLeak) {
      throw new Error("Officer password found in audit metadata.");
    }

    console.log("✅ All Admin audit actions verified.");
    console.log("Audit Records:", auditRecords.length);
    console.log("✅ Admin actor identity verified.");
    console.log("✅ No Officer password in audit records.");

    console.log("\n🎉 OFFICER CREATION TEST PASSED!");
  } catch (error) {
    console.error("\n❌ Officer Creation Test Failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (testOfficerId) {
      await User.deleteOne({
        _id: testOfficerId,
      });

      console.log("🧹 Temporary test officer deleted.");
    }

    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

testOfficerCreation();
