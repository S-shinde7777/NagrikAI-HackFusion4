
const express = require("express");

const router = express.Router();

const {
  createOfficer,
  listOfficers,
  updateOfficerStatus,
} = require("../controllers/adminController");

const {
  protect,
} = require("../middleware/authMiddleware");

const {
  authorizeRoles,
} = require("../middleware/roleMiddleware");


// Admin-only: Create Officer
router.post(
  "/officers",
  protect,
  authorizeRoles("ADMIN"),
  createOfficer
);

// Admin-only: Get all Officers
router.get(
  "/officers",
  protect,
  authorizeRoles("ADMIN"),
  listOfficers
);

// Admin-only: Activate or Deactivate Officer
router.patch(
  "/officers/:id/status",
  protect,
  authorizeRoles("ADMIN"),
  updateOfficerStatus
);

module.exports = router;
