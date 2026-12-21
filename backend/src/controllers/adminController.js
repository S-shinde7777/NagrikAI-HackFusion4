
const User = require("../models/User");
const Department = require("../models/Department");
const mongoose = require("mongoose");

// Create a new officer
const createOfficer = async (req, res) => {
  try {
    const { name, email, password, department_id } = req.body;

    // Validate required fields
    if (!name || !email || !password || !department_id) {
      return res.status(400).json({
        success: false,
        message: "All fields are required.",
      });
    }

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof department_id !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid input format.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    // Verify department
    const department = await Department.findOne({
      department_id: department_id.trim(),
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found.",
      });
    }

    // Check duplicate email
    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered.",
      });
    }

    // Create officer
    const officer = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: "OFFICER",
      department_id: department.department_id,
      is_active: true,
    });

    return res.status(201).json({
      success: true,
      message: "Officer account created successfully.",
      officer: {
        id: officer._id,
        name: officer.name,
        email: officer.email,
        role: officer.role,
        department_id: officer.department_id,
        department_name: department.department_name,
        is_active: officer.is_active,
      },
    });

  } catch (error) {
    console.error("Create officer error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create officer account.",
    });
  }
};


// Get all Officer accounts
const listOfficers = async (req, res) => {
  try {
    const officers = await User.find({
      role: "OFFICER",
    })
      .select("name email role department_id is_active createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const departmentIds = [
      ...new Set(
        officers
          .map((officer) => officer.department_id)
          .filter(Boolean)
      ),
    ];

    const departments = await Department.find({
      department_id: { $in: departmentIds },
    })
      .select("department_id department_name")
      .lean();

    const departmentMap = new Map(
      departments.map((department) => [
        department.department_id,
        department.department_name,
      ])
    );

    const officerList = officers.map((officer) => ({
      ...officer,
      department_name:
        departmentMap.get(officer.department_id) || "Unknown Department",
    }));

    return res.status(200).json({
      success: true,
      count: officerList.length,
      officers: officerList,
    });

  } catch (error) {
    console.error("List officers error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch officer accounts.",
    });
  }
};


// Update Officer account status
const updateOfficerStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Officer ID.",
      });
    }

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_active must be true or false.",
      });
    }

    const officer = await User.findOne({
      _id: id,
      role: "OFFICER",
    });

    if (!officer) {
      return res.status(404).json({
        success: false,
        message: "Officer not found.",
      });
    }

    officer.is_active = is_active;
    await officer.save();

    return res.status(200).json({
      success: true,
      message: is_active
        ? "Officer account activated successfully."
        : "Officer account deactivated successfully.",
      officer: {
        id: officer._id,
        name: officer.name,
        email: officer.email,
        role: officer.role,
        department_id: officer.department_id,
        is_active: officer.is_active,
      },
    });

  } catch (error) {
    console.error("Update officer status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update Officer status.",
    });
  }
};



module.exports = {
  createOfficer,
  listOfficers,
  updateOfficerStatus,
};