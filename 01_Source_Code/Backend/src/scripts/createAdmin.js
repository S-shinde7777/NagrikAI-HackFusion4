
require("dotenv").config();

const mongoose = require("mongoose");
const readlineSync = require("readline-sync");

const connectDB = require("../config/db");
const User = require("../models/User");

const createAdmin = async () => {
  try {
    // Step 1: Connect database
    await connectDB();

    // Step 2: Check existing admin
    const existingAdmin = await User.findOne({
      role: "ADMIN",
    });

    if (existingAdmin) {
      console.log("An Admin account already exists.");
      console.log("Admin creation stopped.");
      return;
    }

    // Step 3: Get admin details
    const name = readlineSync.question("Admin Name: ").trim();

    const email = readlineSync
      .question("Admin Email: ")
      .trim()
      .toLowerCase();

    const password = readlineSync.question(
      "Admin Password: ",
      { hideEchoBack: true }
    );

    const confirmPassword = readlineSync.question(
      "\nConfirm Password: ",
      { hideEchoBack: true }
    );

    // Step 4: Validate input
    if (!name || !email || !password) {
      throw new Error("All fields are required.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Invalid email address.");
    }

    if (password.length < 8) {
      throw new Error(
        "Password must contain at least 8 characters."
      );
    }

    if (password !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    // Step 5: Create Admin
    const admin = await User.create({
      name,
      email,
      password,
      role: "ADMIN",
      is_active: true,
    });

    console.log("\n✅ Admin account created successfully!");
    console.log("Admin ID:", admin._id);
    console.log("Admin Name:", admin.name);
    console.log("Admin Email:", admin.email);
    console.log("Role:", admin.role);

  } catch (error) {
    console.error("\n❌ Admin creation failed:", error.message);

  } finally {
    await mongoose.disconnect();
    console.log("\nMongoDB connection closed.");
  }
};

createAdmin();
