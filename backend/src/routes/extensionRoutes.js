const express = require("express");
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const ctrl = require("../controllers/extensionsController");

const router = express.Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, ctrl.EVIDENCE_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || ".bin").toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`);
  },
});

const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

const evidenceUpload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ALLOWED_IMAGE_MIME.has(file.mimetype) && ALLOWED_IMAGE_EXT.has(ext)) {
      return cb(null, true);
    }
    const err = new Error("Only JPEG, PNG, WEBP, or GIF image files are allowed.");
    err.statusCode = 400;
    return cb(err, false);
  },
});

const handleEvidenceUpload = (req, res, next) => {
  evidenceUpload.fields([
    { name: "before_photo", maxCount: 1 },
    { name: "after_photo", maxCount: 1 },
  ])(req, res, (err) => {
    if (err) {
      return res.status(err.statusCode || 400).json({
        success: false,
        message: err.message || "Invalid evidence image upload.",
      });
    }
    return next();
  });
};

// EXT-01: Live Policy & Schema Changes
router.get("/policies/active-fields", ctrl.getActiveFields);
router.post("/grievances/:grievanceId/policy-answers", ctrl.submitPolicyAnswers);
router.get("/policies", protect, authorizeRoles("ADMIN"), ctrl.listPolicySnapshots);
router.post("/policies/validate-bundle", protect, authorizeRoles("ADMIN"), ctrl.validatePolicyHandler);
router.post("/policies/activate-bundle", protect, authorizeRoles("ADMIN"), ctrl.activatePolicyHandler);

// EXT-02: Adversarial Inputs Audit Logs
router.get("/security/adversarial-logs", protect, authorizeRoles("ADMIN"), ctrl.getAdversarialLogs);

// EXT-03: Department Dependencies & Hand-off Loops
router.get("/tasks", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.listTasks);
router.post("/grievances/:grievanceId/tasks", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.createTasksForGrievance);
router.patch("/tasks/:taskId/status", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.updateTaskStatus);
router.post("/tasks/:taskId/transfer", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.transferTask);

// EXT-04: Field Verification & Anti-Spoofing
router.post(
  "/evidence",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  handleEvidenceUpload,
  ctrl.submitFieldEvidence
);
router.get("/evidence", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.listFieldEvidence);
router.get("/evidence/:evidenceId/file/:kind", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.getEvidenceFile);
router.patch("/evidence/:evidenceId/review", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.reviewFieldEvidence);

// EXT-05: Silent Citizens & Poor Connectivity
router.get("/drafts/:grievanceId/resume", ctrl.resumeDraft);
router.get("/silent-citizens", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.listSilentCitizens);
router.post("/silent-citizens/scan", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.scanSilentCitizens);

// EXT-06: Recurring Hotspots & Possible Root Causes
router.post("/hotspots/analyze", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.analyzeHotspots);
router.get("/hotspots", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.listHotspots);
router.patch("/hotspots/:hotspotId/review", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.reviewHotspot);

// EXT-07: Reopening & Escalating Missed Deadlines
router.post("/grievances/:grievanceId/dispute", ctrl.disputeAndReopen);
router.post("/escalations/check-sla", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.runEscalationCheck);
router.get("/escalations", protect, authorizeRoles("ADMIN", "OFFICER"), ctrl.listEscalations);

module.exports = router;
