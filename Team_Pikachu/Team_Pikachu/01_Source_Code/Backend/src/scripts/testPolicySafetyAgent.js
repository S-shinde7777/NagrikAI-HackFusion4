
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const {
  runPolicySafetyAgent,
} = require("../agents/policySafetyAgent");

const {
  generateTraceId,
} = require("../services/idGenerator");

const runTest = async () => {
  try {
    await connectDB();

    console.log("\n🛡️ Testing Policy & Safety Agent...\n");

    const traceId = generateTraceId();

    // Test 1: High-confidence category.
    console.log("TEST 1: Normal category");

    const normalResult = await runPolicySafetyAgent({
      category_id: "C006",
      confidence: 0.95,
      grievance_id: "TEST-POLICY-001",
      trace_id: traceId,
    });

    console.log(
      JSON.stringify(normalResult, null, 2)
    );

    // Test 2: Low-confidence classification.
    console.log("\nTEST 2: Low confidence");

    const lowConfidenceResult =
      await runPolicySafetyAgent({
        category_id: "C006",
        confidence: 0.50,
        grievance_id: "TEST-POLICY-002",
        trace_id: traceId,
      });

    console.log(
      JSON.stringify(lowConfidenceResult, null, 2)
    );

    // Test 3: Invalid category.
    console.log("\nTEST 3: Unknown category");

    const invalidResult =
      await runPolicySafetyAgent({
        category_id: "INVALID_CATEGORY",
        confidence: 0.95,
        grievance_id: "TEST-POLICY-003",
        trace_id: traceId,
      });

    console.log(
      JSON.stringify(invalidResult, null, 2)
    );

    console.log("\n✅ Policy Safety tests completed!");
  } catch (error) {
    console.error("\n❌ Test failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
