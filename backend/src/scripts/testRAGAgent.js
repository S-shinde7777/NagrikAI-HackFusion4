
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const {
  analyzeWithRAG,
} = require("../agents/ragAgent");

const testRAGAgent = async () => {
  try {
    await connectDB();

    const complaint =
      "Garbage has not been collected in our locality for five days. It is creating a bad smell and residents are facing problems.";

    console.log("\n🔎 RAG Agent searching historical grievances...\n");

    const result = await analyzeWithRAG(complaint);

    console.log("✅ RAG analysis completed!\n");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("\n❌ RAG Agent test failed:");
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("\n🔌 MongoDB connection closed.");
  }
};

testRAGAgent();
