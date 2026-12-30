require("dotenv").config();

const mongoose = require("mongoose");
const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");

(async () => {
  try {
    const uri =
      process.env.MONGODB_URI || process.env.MONGO_URI || process.env.MONGO_URL;

    await mongoose.connect(uri);

    const id = "NAG-MY7B9902-EBC47056";

    const grievance = await Grievance.findOne({
      grievance_id: id,
    }).lean();

    console.log("\nTEXT GRIEVANCE:");
    console.log(
      grievance
        ? {
            grievance_id: grievance.grievance_id,
            status: grievance.status,
            citizen_confirmed: grievance.citizen_confirmed,
            intake_channel: grievance.intake_channel,
            language: grievance.language,
            complaint_text: grievance.complaint_text,

            department_id: grievance.department_id,
            assigned_department_id: grievance.assigned_department_id,

            sla_days: grievance.sla_days,
            sla_deadline: grievance.sla_deadline,
          }
        : null,
    );

    const workOrders = await WorkOrder.find({
      grievance_id: id,
    }).lean();

    console.log("\nWORK ORDERS:");
    console.log(
      workOrders.map((item) => ({
        work_order_id: item.work_order_id,
        status: item.status,
        is_mock: item.is_mock,
      })),
    );

    console.log("\nPERSISTENCE CHECK:");
    console.log("Grievance exists:", Boolean(grievance));
    console.log("TEXT channel:", grievance?.intake_channel === "TEXT");
    console.log("DRAFT status:", grievance?.status === "DRAFT");
    console.log("Not confirmed:", grievance?.citizen_confirmed === false);
    console.log("No WorkOrder:", workOrders.length === 0);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
