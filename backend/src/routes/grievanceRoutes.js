const express = require("express");
const router = express.Router();

const {
  confirmGrievance,
} = require("../controllers/grievanceController");

const {
  submitClarification,
} = require("../controllers/clarificationController");

// Citizen confirms an analyzed grievance
router.post("/:grievance_id/confirm", confirmGrievance);

// Citizen submits clarification for an existing grievance
router.post("/:grievance_id/clarification", submitClarification);

module.exports = router;