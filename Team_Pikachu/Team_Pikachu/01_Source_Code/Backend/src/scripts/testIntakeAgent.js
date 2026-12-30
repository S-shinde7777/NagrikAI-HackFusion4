
require("dotenv").config();

const {
  analyzeComplaint,
} = require("../agents/intakeAgent");

const testIntakeAgent = async () => {
  try {
    const complaint =
      "Garbage has not been collected in our locality for five days. It is creating a very bad smell and people are facing problems.";

    console.log("🤖 Intake Agent is analyzing complaint...\n");

    const result = await analyzeComplaint(complaint);

    console.log("✅ Intake Agent completed successfully!\n");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("❌ Intake Agent test failed:");
    console.error(error.message);
    process.exitCode = 1;
  }
};

testIntakeAgent();
