const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Health check API
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "NagrikAI backend is running!",
    project: "NagrikAI - HackFusion 4",
    status: "online"
  });
});

// Root route
app.get("/", (req, res) => {
  res.send("Welcome to NagrikAI API");
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`NagrikAI backend running on port ${PORT}`);
});