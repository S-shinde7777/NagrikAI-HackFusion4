
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Grievance = require("../models/Grievance");

const {
  analyzePredictiveIntelligence,
} = require("../agents/predictiveIntelligenceAgent");

const {
  generateTraceId,
} = require("../services/idGenerator");

const runTest = async () => {
  const testIds = [];
  const now = new Date();

  try {
    await connectDB();

    console.log("\n🔮 Preparing synthetic test grievances...\n");

    const testCases = [
      {
        label: "OVERDUE",
        days: -3,
        priority: "HIGH",
      },
      {
        label: "DUE_TODAY",
        days: 0,
        priority: "MEDIUM",
      },
      {
        label: "DUE_SOON",
        days: 2,
        priority: "URGENT",
      },
    ];

    for (const testCase of testCases) {
      const id = `TEST-PRED-${testCase.label}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      testIds.push(id);

      const deadline = new Date(now);
      deadline.setDate(
        deadline.getDate() + testCase.days
      );

      await Grievance.create({
        grievance_id: id,
        complaint_text:
          `Synthetic test grievance for ${testCase.label} SLA analysis.`,
        category_id: "C006",
        broad_location_taluka: "Demo Predictive Taluka",
        broad_location_locality: "Demo Predictive Locality",
        priority: testCase.priority,
        status: "SUBMITTED",
        citizen_confirmed: true,
        sla_deadline: deadline,
        sensitive: false,
        identity_hiding: false,
        data_origin: "SYNTHETIC_DEMO",
      });
    }

    console.log("✅ 3 synthetic grievances created.");

    const result = await analyzePredictiveIntelligence({
      trace_id: generateTraceId(),
    });

    console.log("\n📊 RISK SUMMARY:");
    console.log(JSON.stringify(result.risk_summary, null, 2));

    console.log("\n🚨 RISK ALERTS:");
    console.log(
      JSON.stringify(
        result.risk_alerts.filter((item) =>
          testIds.includes(item.grievance_id)
        ),
        null,
        2
      )
    );

    console.log("\n📍 RECURRING PATTERNS:");
    console.log(
      JSON.stringify(result.recurring_patterns, null, 2)
    );

    console.log("\n🤖 AI INTELLIGENCE:");
    console.log(
      JSON.stringify(result.intelligence_insights, null, 2)
    );

    console.log("\n✅ Predictive Intelligence test completed!");
  } catch (error) {
    console.error("\n❌ Full test error:", error);
    process.exitCode = 1;
  } finally {
    if (testIds.length > 0) {
      await Grievance.deleteMany({
        grievance_id: { $in: testIds },
      });

      console.log("🧹 Synthetic test records removed.");
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
