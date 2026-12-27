const Category = require("../models/Category");
const Department = require("../models/Department");

// GET public category reference data
const getCategories = async (req, res) => {
  try {
    const categories = await Category.find()
      .select(
        "category_id category subcategory responsible_department_id responsible_department sla_days -_id"
      )
      .sort({ category_id: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: categories.length,
      data: categories,
    });
  } catch (error) {
    console.error("Get categories error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch categories.",
    });
  }
};

// GET public department reference data
const getDepartments = async (req, res) => {
  try {
    const departments = await Department.find()
      .select("department_id department_name service_scope -_id")
      .sort({ department_id: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: departments.length,
      data: departments,
    });
  } catch (error) {
    console.error("Get departments error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch departments.",
    });
  }
};

module.exports = {
  getCategories,
  getDepartments,
};
