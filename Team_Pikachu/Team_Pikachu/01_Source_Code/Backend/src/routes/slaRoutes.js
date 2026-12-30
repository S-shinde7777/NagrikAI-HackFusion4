
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const {
  authorizeRoles,
} = require("../middleware/roleMiddleware");

const SLAAlert = require("../models/SLAAlert");
const { createAuditLog } = require("../services/auditService");

const {
  monitorSLA,
  syncPersistentSLAAlerts,
} = require("../services/slaService");

const {
  analyzePredictiveIntelligence,
} = require("../agents/predictiveIntelligenceAgent");

// Shared helper: enforce department isolation.
const getDepartmentScope = (req, res) => {
  if (req.user.role === "OFFICER") {
    if (!req.user.department_id) {
      res.status(403).json({
        success: false,
        message: "Officer department is not assigned.",
      });

      return null;
    }

    return {
      department_id: req.user.department_id,
    };
  }

  return {};
};

// Shared helper: actor information for audit records.
const getAuditActor = (req) => ({
  actor_type:
    req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
  actor_id: req.user.id.toString(),
});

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

// Admin and Officer: Get current calculated SLA alerts.
router.get(
  "/alerts",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  async (req, res) => {
    try {
      const departmentScope = getDepartmentScope(req, res);

      if (!departmentScope) {
        return;
      }

      const options =
        req.user.role === "OFFICER"
          ? { departmentId: departmentScope.department_id }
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

// Admin and Officer: Get persistent SLA alert history.
router.get(
  "/alerts/history",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  async (req, res) => {
    try {
      const departmentScope = getDepartmentScope(req, res);

      if (!departmentScope) {
        return;
      }

      const page = Number.parseInt(req.query.page, 10) || 1;
      const limit = Number.parseInt(req.query.limit, 10) || 20;

      if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50
      ) {
        return res.status(400).json({
          success: false,
          message: "Page must be positive and limit must be between 1 and 50.",
        });
      }

      const allowedStatuses = [
        "ACTIVE",
        "ACKNOWLEDGED",
        "RESOLVED",
        "EXPIRED",
      ];

      const query = {
        ...departmentScope,
      };

      if (req.query.status) {
        if (!allowedStatuses.includes(req.query.status)) {
          return res.status(400).json({
            success: false,
            message: "Invalid alert status filter.",
          });
        }

        query.status = req.query.status;
      }

      const [alerts, total] = await Promise.all([
        SLAAlert.find(query)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),

        SLAAlert.countDocuments(query),
      ]);

      return res.status(200).json({
        success: true,
        message: "Persistent SLA alert history retrieved successfully.",
        data: {
          alerts,
          pagination: {
            page,
            limit,
            total,
            total_pages: Math.ceil(total / limit),
          },
        },
      });
    } catch (error) {
      console.error("SLA alert history error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to retrieve SLA alert history.",
      });
    }
  }
);

// Admin and Officer: Acknowledge an active SLA alert.
router.patch(
  "/alerts/:id/acknowledge",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  async (req, res) => {
    const session = await mongoose.startSession();

    try {
      const departmentScope = getDepartmentScope(req, res);

      if (!departmentScope) {
        return;
      }

      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid SLA alert ID.",
        });
      }

      const query = {
        _id: req.params.id,
        ...departmentScope,
      };

      let updatedAlert = null;

      await session.withTransaction(async () => {
        const alert = await SLAAlert.findOne(query).session(session);

        if (!alert) {
          const error = new Error("SLA alert not found.");
          error.statusCode = 404;
          throw error;
        }

        if (alert.status !== "ACTIVE") {
          const error = new Error(
            `Only ACTIVE alerts can be acknowledged. Current status: ${alert.status}.`
          );
          error.statusCode = 409;
          throw error;
        }

        alert.status = "ACKNOWLEDGED";
        alert.acknowledged_by = req.user.id;
        alert.acknowledged_at = new Date();

        await alert.save({ session });

        await createAuditLog({
          ...getAuditActor(req),
          action: "SLA_ALERT_ACKNOWLEDGED",
          entity_type: "SYSTEM",
          entity_id: alert._id.toString(),
          decision_summary:
            "An authorized user acknowledged an SLA alert.",
          metadata: {
            grievance_id: alert.grievance_id.toString(),
            department_id: alert.department_id,
            alert_type: alert.alert_type,
          },
          session,
        });

        updatedAlert = alert;
      });

      return res.status(200).json({
        success: true,
        message: "SLA alert acknowledged successfully.",
        data: updatedAlert,
      });
    } catch (error) {
      console.error("SLA alert acknowledgment error:", error);

      return res.status(error.statusCode || 500).json({
        success: false,
        message:
          error.statusCode
            ? error.message
            : "Failed to acknowledge SLA alert.",
      });
    } finally {
      await session.endSession();
    }
  }
);

// Admin and Officer: Resolve an active or acknowledged SLA alert.
router.patch(
  "/alerts/:id/resolve",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  async (req, res) => {
    const session = await mongoose.startSession();

    try {
      const departmentScope = getDepartmentScope(req, res);

      if (!departmentScope) {
        return;
      }

      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid SLA alert ID.",
        });
      }

      const resolutionNote =
        typeof req.body.resolution_note === "string"
          ? req.body.resolution_note.trim()
          : "";

      if (!resolutionNote || resolutionNote.length > 1000) {
        return res.status(400).json({
          success: false,
          message:
            "A resolution note is required and must not exceed 1000 characters.",
        });
      }

      const query = {
        _id: req.params.id,
        ...departmentScope,
      };

      let updatedAlert = null;

      await session.withTransaction(async () => {
        const alert = await SLAAlert.findOne(query).session(session);

        if (!alert) {
          const error = new Error("SLA alert not found.");
          error.statusCode = 404;
          throw error;
        }

        if (
          !["ACTIVE", "ACKNOWLEDGED"].includes(alert.status)
        ) {
          const error = new Error(
            `Only ACTIVE or ACKNOWLEDGED alerts can be resolved. Current status: ${alert.status}.`
          );
          error.statusCode = 409;
          throw error;
        }

        alert.status = "RESOLVED";
        alert.resolved_by = req.user.id;
        alert.resolved_at = new Date();
        alert.resolution_note = resolutionNote;

        await alert.save({ session });

        await createAuditLog({
          ...getAuditActor(req),
          action: "SLA_ALERT_RESOLVED",
          entity_type: "SYSTEM",
          entity_id: alert._id.toString(),
          decision_summary:
            "An authorized user resolved an SLA alert.",
          metadata: {
            grievance_id: alert.grievance_id.toString(),
            department_id: alert.department_id,
            alert_type: alert.alert_type,
            resolution_note: resolutionNote,
          },
          session,
        });

        updatedAlert = alert;
      });

      return res.status(200).json({
        success: true,
        message: "SLA alert resolved successfully.",
        data: updatedAlert,
      });
    } catch (error) {
      console.error("SLA alert resolution error:", error);

      return res.status(error.statusCode || 500).json({
        success: false,
        message:
          error.statusCode
            ? error.message
            : "Failed to resolve SLA alert.",
      });
    } finally {
      await session.endSession();
    }
  }
);

// Admin: Run on-demand SLA monitoring and persist alerts.
router.post(
  "/monitor",
  protect,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const result = await monitorSLA();

      const persistenceResult =
        await syncPersistentSLAAlerts();

      return res.status(200).json({
        success: true,
        message: "SLA monitoring and persistent alert synchronization completed successfully.",
        data: {
          ...result,
          persistence: persistenceResult.summary,
        },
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
