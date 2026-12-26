
const express = require("express");

const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const {
  authorizeRoles,
} = require("../middleware/roleMiddleware");

const {
  monitorSLA,
} = require("../services/slaService");

const {
  analyzePredictiveIntelligence,
} = require("../agents/predictiveIntelligenceAgent");

// Admin: Get global SLA overview.
router.get(
  "/overview",
  protect,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const result = await monitorSLA();

      return res.status(200).json({
        success: true,
        message: "SLA overview retrieved successfully.",
        data: result.summary,
        generated_at: result.generated_at,
      });
    } catch (error) {
      console.error("SLA overview error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to retrieve SLA overview.",
      });
    }
  }
);

// Admin and Officer: Get SLA alerts.
router.get(
  "/alerts",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  async (req, res) => {
    try {
      const options =
        req.user.role === "OFFICER"
          ? { departmentId: req.user.department_id }
          : {};

      const result = await monitorSLA(options);

      return res.status(200).json({
        success: true,
        message: "SLA alerts retrieved successfully.",
        data: result,
      });
    } catch (error) {
      console.error("SLA alerts error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to retrieve SLA alerts.",
      });
    }
  }
);

// Admin: Run on-demand SLA monitoring.
router.post(
  "/monitor",
  protect,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const result = await monitorSLA();

      return res.status(200).json({
        success: true,
        message: "SLA monitoring completed successfully.",
        data: result,
      });
    } catch (error) {
      console.error("SLA monitoring error:", error);

      return res.status(500).json({
        success: false,
        message: "SLA monitoring failed.",
      });
    }
  }
);

// Admin: Run predictive intelligence analysis.
router.get(
  "/predictive-analysis",
  protect,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const result = await analyzePredictiveIntelligence({
        trace_id: req.headers["x-trace-id"] || null,
      });

      return res.status(200).json({
        success: true,
        message: "Predictive SLA analysis completed successfully.",
        data: result,
      });
    } catch (error) {
      console.error("Predictive SLA analysis error:", error);

      return res.status(500).json({
        success: false,
        message: "Predictive analysis failed.",
      });
    }
  }
);

module.exports = router;
