require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Category = require("../models/Category");

const runTest = async () => {
  try {
    await connectDB();

    const categories = await Category.find({
      $or: [
        { sensitive: true },
        { identity_hiding: true },
      ],
    }).select(
      "category_id category subcategory sensitive identity_hiding auto_resolution_allowed"
    );

    console.log("\n🔒 SENSITIVE CATEGORIES:\n");

    console.log(JSON.stringify(categories, null, 2));

    console.log(`\nTotal: ${categories.length}`);

  } catch (error) {
    console.error("Error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

runTest();