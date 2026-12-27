
const Category = require("../models/Category");
const Department = require("../models/Department");
const GrievanceHistory = require("../models/GrievanceHistory");

// GET all categories
const getCategories = async (req, res) => {
  try {
    const categories = await Category.find().sort({ category_id: 1 });

    res.status(200).json({
      success: true,
      count: categories.length,
      data: categories,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch categories",
      error: error.message,
    });
  }
};

// GET all departments
const getDepartments = async (req, res) => {
  try {
    const departments = await Department.find().sort({
      department_id: 1,
    });

    res.status(200).json({
      success: true,
      count: departments.length,
      data: departments,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch departments",
      error: error.message,
    });
  }
};

// GET grievance history
const getGrievanceHistory = async (req, res) => {
  try {
    const grievances = await GrievanceHistory.find().sort({
      grievance_id: 1,
    });

    res.status(200).json({
      success: true,
      count: grievances.length,
      data: grievances,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch grievance history",
      error: error.message,
    });
  }
};

module.exports = {
  getCategories,
  getDepartments,
  getGrievanceHistory,
};
