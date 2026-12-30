
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Grievance = require("../models/Grievance");

const {
  detectDuplicates,
} = require("../agents/duplicateAgent");

const runTest = async () => {
  let testGrievanceId = null;

  try {
    await connectDB();

    testGrievanceId = `TEST-DUP-${Date.now()}`;

    // Temporary synthetic candidate for testing.
    await Grievance.create({
      grievance_id: testGrievanceId,
      complaint_text:
        "Garbage has not been collected from our locality for several days. Waste is accumulating near the road.",
      category_id: "C006",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
      status: "SUBMITTED",
      sensitive: false,
      identity_hiding: false,
      data_origin: "SYNTHETIC_DEMO",
    });

    console.log("\n🔎 Running Duplicate Detection Agent...\n");

    const result = await detectDuplicates({
      complaint_text:
        "The garbage collection vehicle is not coming to our locality. Waste has been piling up near the road for days.",
      category_id: "C006",
      broad_location_taluka: "Demo Taluka",
      broad_location_locality: "Demo Locality",
    });

    console.log(
      JSON.stringify(result, null, 2)
    );

    console.log("\n✅ Duplicate detection test completed!");
  } catch (error) {
    console.error("\n❌ Test failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (testGrievanceId) {
      await Grievance.deleteOne({
        grievance_id: testGrievanceId,
      });

      console.log("🧹 Temporary test grievance removed.");
    }

    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
};

runTest();
