
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const dataRoutes = require("./routes/dataRoutes");
const grievanceRoutes = require("./routes/grievanceRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const officerRoutes = require("./routes/officerRoutes");
const resolutionReviewRoutes = require("./routes/resolutionReviewRoutes");
const slaRoutes = require("./routes/slaRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api", dataRoutes);
app.use("/api/grievances", grievanceRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/officer", officerRoutes);
app.use("/api/resolution-review", resolutionReviewRoutes);
app.use("/api/sla", slaRoutes);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "NagrikAI backend is running!",
    project: "NagrikAI - HackFusion 4",
    status: "online",
  });
});

app.get("/", (req, res) => {
  res.send("Welcome to NagrikAI API");
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`NagrikAI backend running on port ${PORT}`);
  });
};

startServer();
