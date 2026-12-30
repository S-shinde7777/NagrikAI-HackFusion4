require("dotenv").config();

const mongoose = require("mongoose");
const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");

(async () => {
  try {
    const uri =
      process.env.MONGODB_URI ||
      process.env.MONGO_URI ||
      process.env.MONGO_URL;

    await mongoose.connect(uri);

    const id = "NAG-MY631QFP-0914571C";

    const grievance = await Grievance.findOne({
      grievance_id: id,
    }).lean();

    console.log("\nGRIEVANCE:");
    console.log(grievance ? {
      grievance_id: grievance.grievance_id,
      status: grievance.status,
      citizen_confirmed: grievance.citizen_confirmed,
      intake_channel: grievance.intake_channel,
      trace_id: grievance.trace_id,
    } : null);

    const workOrders = await WorkOrder.find({
      grievance_id: id,
    }).lean();

    console.log("\nWORK ORDERS:");
    console.log(workOrders.map((item) => ({
      work_order_id: item.work_order_id,
      status: item.status,
      is_mock: item.is_mock,
    })));

  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
