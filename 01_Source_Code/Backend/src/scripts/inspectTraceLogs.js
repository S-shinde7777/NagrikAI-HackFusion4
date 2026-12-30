require("dotenv").config();

const connectDB = require("../config/db");
const AuditLog = require("../models/AuditLog");
const mongoose = require("mongoose");

(async () => {
  try {
    await connectDB();

    const logs = await AuditLog.find({
      trace_id: { $type: "string", $ne: "" }
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .select("trace_id action createdAt")
      .lean();

    console.log(JSON.stringify(logs, null, 2));
  } catch (error) {
    console.error(error);
  } finally {
    await mongoose.connection.close();
  }
})();
