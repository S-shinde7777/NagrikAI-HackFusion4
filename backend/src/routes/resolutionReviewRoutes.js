
const express = require("express");
const router = express.Router();

const {
  getPendingResolutions,
  approveResolution,
  rejectResolution,
} = require("../controllers/resolutionReviewController");

const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

// Admin and Officers can access resolution review.
router.get(
  "/pending",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  getPendingResolutions
);

router.patch(
  "/:grievanceId/approve",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  approveResolution
);

router.patch(
  "/:grievanceId/reject",
  protect,
  authorizeRoles("ADMIN", "OFFICER"),
  rejectResolution
);

module.exports = router;
