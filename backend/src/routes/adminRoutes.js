
const express = require("express");

const router = express.Router();

const {
  createOfficer,
  listOfficers,
  updateOfficerStatus,
  reassignOfficerDepartment,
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

// Admin-only: Reassign Officer Department
router.patch(
  "/officers/:id/department",
  protect,
  authorizeRoles("ADMIN"),
  reassignOfficerDepartment
);

module.exports = router;
