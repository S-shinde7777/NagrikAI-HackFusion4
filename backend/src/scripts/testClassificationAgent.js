
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../config/db");

const {
  classifyComplaint,
} = require("../agents/classificationAgent");

const testClassificationAgent = async () => {
  try {
    await connectDB();

    const complaint =
      "Garbage has not been collected in our locality for five days. It is creating a bad smell and residents are facing problems.";

    console.log("\n🤖 Classification Agent is working...\n");

    const result = await classifyComplaint(complaint);

    console.log("✅ Classification completed!\n");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("\n❌ Classification test failed:");
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("\n🔌 MongoDB connection closed.");
  }
};

testClassificationAgent();
