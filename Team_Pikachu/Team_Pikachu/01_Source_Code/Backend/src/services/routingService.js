
const Department = require("../models/Department");

const resolveDepartment = async (category) => {
  if (!category || !category.responsible_department_id) {
    throw new Error("Valid category with department mapping is required.");
  }

  const department = await Department.findOne({
    department_id: category.responsible_department_id,
  });

  if (!department) {
    throw new Error(
      `Department mapping not found: ${category.responsible_department_id}`
    );
  }

  return {
    department_id: department.department_id,
    department_name: department.department_name,
    service_scope: department.service_scope,
    jurisdiction_type: department.jurisdiction_type,
    jurisdiction_mapping: department.jurisdiction_mapping,
    assigned_officer: null,
    is_mock: true,
  };
};

module.exports = {
  resolveDepartment,
};