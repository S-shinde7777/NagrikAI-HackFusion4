const express = require("express");
const router = express.Router();

const {
  getPublicDashboard,
} = require("../controllers/publicDashboardController");

router.get("/dashboard", getPublicDashboard);

module.exports = router;