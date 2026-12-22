const User = require("../models/User");
const Department = require("../models/Department");
const mongoose = require("mongoose");
const { createAuditLog } = require("../services/auditService");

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

    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();
    // Create Officer and Audit Log atomically
    let officer;

    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        // Check duplicate email inside transaction
        const existingUser = await User.findOne({
          email: normalizedEmail,
        }).session(session);

        if (existingUser) {
          const error = new Error("Email is already registered.");
          error.statusCode = 409;
          throw error;
        }

        // Create Officer
        const [createdOfficer] = await User.create(
          [
            {
              name: name.trim(),
              email: normalizedEmail,
              password,
              role: "OFFICER",
              department_id: department.department_id,
              is_active: true,
            },
          ],
          { session },
        );

        officer = createdOfficer;

        // Create Audit Log in the same transaction
        await createAuditLog({
          actor_type: "ADMIN",
          actor_id: req.user.id.toString(),
          action: "OFFICER_CREATED",
          entity_type: "USER",
          entity_id: officer._id.toString(),
          decision_summary: "Admin created a new Officer account.",
          metadata: {
            officer_name: officer.name,
            department_id: officer.department_id,
            department_name: department.department_name,
          },
          session,
        });
      });
    } finally {
      await session.endSession();
    }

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

    if (error.code === 11000 || error.statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered.",
      });
    }
    if (error.statusCode === 404) {
      return res.status(404).json({
        success: false,
        message: error.message,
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
        officers.map((officer) => officer.department_id).filter(Boolean),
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
      ]),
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


const updateOfficerStatus = async (req, res) => {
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

  const session = await mongoose.startSession();

  try {
    let officer;
    let previousStatus;

    await session.withTransaction(async () => {
      officer = await User.findOne({
        _id: id,
        role: "OFFICER",
      }).session(session);

      if (!officer) {
        const error = new Error("Officer not found.");
        error.statusCode = 404;
        throw error;
      }

      previousStatus = officer.is_active;

      officer.is_active = is_active;
      await officer.save({ session });

      await createAuditLog({
        actor_type: "ADMIN",
        actor_id: req.user.id.toString(),
        action: is_active
          ? "OFFICER_ACTIVATED"
          : "OFFICER_DEACTIVATED",
        entity_type: "USER",
        entity_id: officer._id.toString(),
        decision_summary: is_active
          ? "Admin activated an Officer account."
          : "Admin deactivated an Officer account.",
        metadata: {
          officer_name: officer.name,
          previous_status: previousStatus,
          new_status: is_active,
        },
        session,
      });
    });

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

    if (error.statusCode === 404) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to update Officer status.",
    });
  } finally {
    await session.endSession();
  }
};

// Reassign Officer to another department

const reassignOfficerDepartment = async (req, res) => {
  const { id } = req.params;
  const { department_id } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid Officer ID.",
    });
  }

  if (
    typeof department_id !== "string" ||
    !department_id.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid department_id is required.",
    });
  }

  const session = await mongoose.startSession();

  try {
    let officer;
    let department;
    let previousDepartmentId;

    await session.withTransaction(async () => {
      officer = await User.findOne({
        _id: id,
        role: "OFFICER",
      }).session(session);

      if (!officer) {
        const error = new Error("Officer not found.");
        error.statusCode = 404;
        throw error;
      }

      department = await Department.findOne({
        department_id: department_id.trim(),
      }).session(session);

      if (!department) {
        const error = new Error("Department not found.");
        error.statusCode = 404;
        throw error;
      }

      previousDepartmentId = officer.department_id;

      officer.department_id = department.department_id;
      await officer.save({ session });

      await createAuditLog({
        actor_type: "ADMIN",
        actor_id: req.user.id.toString(),
        action: "OFFICER_DEPARTMENT_REASSIGNED",
        entity_type: "USER",
        entity_id: officer._id.toString(),
        decision_summary:
          "Admin reassigned an Officer to another department.",
        metadata: {
          officer_name: officer.name,
          previous_department_id: previousDepartmentId,
          new_department_id: department.department_id,
          new_department_name: department.department_name,
        },
        session,
      });
    });

    return res.status(200).json({
      success: true,
      message: "Officer department reassigned successfully.",
      officer: {
        id: officer._id,
        name: officer.name,
        role: officer.role,
        previous_department_id: previousDepartmentId,
        department_id: officer.department_id,
        department_name: department.department_name,
      },
    });
  } catch (error) {
    console.error("Reassign officer department error:", error);

    if (error.statusCode === 404) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to reassign Officer department.",
    });
  } finally {
    await session.endSession();
  }
};


module.exports = {
  createOfficer,
  listOfficers,
  updateOfficerStatus,
  reassignOfficerDepartment,
};
