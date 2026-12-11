
const express = require("express");
const router = express.Router();

const {
  getCategories,
  getDepartments,
  getGrievanceHistory,
} = require("../controllers/dataController");

router.get("/categories", getCategories);
router.get("/departments", getDepartments);
router.get("/grievances/history", getGrievanceHistory);

module.exports = router;
