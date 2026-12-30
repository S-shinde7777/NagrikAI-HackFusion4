
const express = require("express");

const router = express.Router();

const {
  createOfficer,
  listOfficers,
  updateOfficerStatus,
  reassignOfficerDepartment,
} = require("../controllers/adminController");

const {
  listDuplicateGroups,
  reviewDuplicateGroup,
} = require("../controllers/duplicateReviewController");

const {
  listHumanReviews,
  decideHumanReview,
} = require("../controllers/humanReviewController");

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

// Admin-only: List duplicate groups
router.get(
  "/duplicate-groups",
  protect,
  authorizeRoles("ADMIN"),
  listDuplicateGroups
);

// Admin-only: Confirm or reject duplicate group
router.patch(
  "/duplicate-groups/:groupId/review",
  protect,
  authorizeRoles("ADMIN"),
  reviewDuplicateGroup
);

// Admin-only: Human Review Queue
router.get(
  "/human-reviews",
  protect,
  authorizeRoles("ADMIN"),
  listHumanReviews
);

// Admin-only: Decide Human Review (approve routing/assign or reject)
router.patch(
  "/human-reviews/:grievanceId",
  protect,
  authorizeRoles("ADMIN"),
  decideHumanReview
);

module.exports = router;
