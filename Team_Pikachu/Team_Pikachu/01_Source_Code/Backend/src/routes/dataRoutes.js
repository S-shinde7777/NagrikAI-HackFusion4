const express = require("express");
const router = express.Router();

const {
  getCategories,
  getDepartments,
} = require("../controllers/dataController");

router.get("/categories", getCategories);
router.get("/departments", getDepartments);

module.exports = router;
