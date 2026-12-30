
const express = require("express");
const router = express.Router();

const {
  confirmGrievance,
} = require("../controllers/grievanceController");

const {
  submitClarification,
} = require("../controllers/clarificationController");

const {
  trackGrievance,
} = require("../controllers/trackingController");

const {
  processVoiceGrievance,
} = require("../controllers/voiceController");

const {
  handleVoiceUpload,
} = require("../middleware/voiceUploadMiddleware");

const {
  processTextGrievance,
} = require("../controllers/textController");

// Citizen submits a voice-based grievance
router.post(
  "/voice",
  handleVoiceUpload,
  processVoiceGrievance
);

// Citizen submits a text-based grievance
router.post(
  "/text",
  processTextGrievance
);

// Citizen confirms an analyzed grievance
router.post("/:grievance_id/confirm", confirmGrievance);

// Citizen submits clarification for an existing grievance
router.post("/:grievance_id/clarification", submitClarification);

// Citizen tracks a confirmed grievance
router.get("/:grievance_id/track", trackGrievance);

module.exports = router;
