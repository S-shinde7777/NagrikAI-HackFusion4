const express = require("express");
const router = express.Router();

const {
  confirmGrievance,
} = require("../controllers/grievanceController");

router.post("/:grievance_id/confirm", confirmGrievance);

module.exports = router;