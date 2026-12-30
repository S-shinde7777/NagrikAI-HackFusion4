require("dotenv").config();

const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");

(async () => {
  try {
    await mongoose.connect(
      process.env.MONGODB_URI ||
      process.env.MONGO_URI ||
      process.env.MONGO_URL
    );

    const traceId = "249cfff9-1fa2-457d-b272-ef56292bb15e";

    const logs = await AuditLog.find({ trace_id: traceId })
      .select("trace_id action actor_type agent_name action_status createdAt")
      .lean();

    console.log("TRACE ID:", traceId);
    console.log("AUDIT EVENTS:", logs.length);
    console.log(JSON.stringify(logs, null, 2));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
