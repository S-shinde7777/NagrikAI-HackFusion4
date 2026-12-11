
const { loadAllData } = require("../config/dataLoader");

const getCategories = async (req, res) => {
  try {
    const data = await loadAllData();

    res.json({
      success: true,
      count: data.categories.length,
      data: data.categories,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to load categories",
    });
  }
};

const getDepartments = async (req, res) => {
  try {
    const data = await loadAllData();

    res.json({
      success: true,
      count: data.departments.length,
      data: data.departments,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to load departments",
    });
  }
};

const getGrievanceHistory = async (req, res) => {
  try {
    const data = await loadAllData();

    res.json({
      success: true,
      count: data.grievanceHistory.length,
      data: data.grievanceHistory,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to load grievance history",
    });
  }
};

module.exports = {
  getCategories,
  getDepartments,
  getGrievanceHistory,
};
