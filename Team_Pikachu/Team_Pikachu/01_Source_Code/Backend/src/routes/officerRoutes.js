
const express = require("express");
const router = express.Router();

const {
  getDepartmentWorkOrders,
  acceptWorkOrder,
  startWorkOrder,
  submitWorkOrderResolution,
} = require("../controllers/officerController");

const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

// Officer-only department work order queue.
router.get(
  "/work-orders",
  protect,
  authorizeRoles("OFFICER"),
  getDepartmentWorkOrders
);

// Accept an unclaimed department WorkOrder.
router.patch(
  "/work-orders/:workOrderId/accept",
  protect,
  authorizeRoles("OFFICER"),
  acceptWorkOrder
);

// Start an accepted WorkOrder.
router.patch(
  "/work-orders/:workOrderId/start",
  protect,
  authorizeRoles("OFFICER"),
  startWorkOrder
);

router.patch(
  "/work-orders/:workOrderId/submit-resolution",
  protect,
  authorizeRoles("OFFICER"),
  submitWorkOrderResolution
);

module.exports = router;
