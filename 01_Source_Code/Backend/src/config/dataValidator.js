
const validateDataset = (name, records, requiredColumns, idField) => {
  const errors = [];

  if (!records.length) {
    errors.push(`${name}: Dataset is empty`);
    return errors;
  }

  // Check required columns
  requiredColumns.forEach((column) => {
    if (!(column in records[0])) {
      errors.push(`${name}: Missing column ${column}`);
    }
  });

  // Check empty required values
  records.forEach((record, index) => {
    requiredColumns.forEach((column) => {
      if (!record[column] || !record[column].trim()) {
        errors.push(
          `${name}: Empty ${column} at row ${index + 2}`
        );
      }
    });
  });

  // Check unique IDs
  const ids = records.map((record) => record[idField]);
  const uniqueIds = new Set(ids);

  if (uniqueIds.size !== ids.length) {
    errors.push(`${name}: Duplicate ${idField} found`);
  }

  return errors;
};

const validateAllData = ({ categories, departments, grievanceHistory }) => {
  const errors = [];

  errors.push(
    ...validateDataset(
      "Categories",
      categories,
      [
        "category_id",
        "category",
        "subcategory",
        "responsible_department_id",
        "sla_days",
        "sensitive",
        "identity_hiding",
        "auto_resolution_allowed",
      ],
      "category_id"
    )
  );

  errors.push(
    ...validateDataset(
      "Departments",
      departments,
      ["department_id", "department_name"],
      "department_id"
    )
  );

  errors.push(
    ...validateDataset(
      "Grievance History",
      grievanceHistory,
      [
        "grievance_id",
        "complaint_text",
        "category_id",
        "department_id",
        "submission_date",
        "sla_days",
      ],
      "grievance_id"
    )
  );

  // Validate department references
  const departmentIds = new Set(
    departments.map((item) => item.department_id)
  );

  categories.forEach((category) => {
    if (!departmentIds.has(category.responsible_department_id)) {
      errors.push(
        `Category ${category.category_id}: Invalid department reference`
      );
    }
  });

  // Validate category and department references in history
  const categoryIds = new Set(
    categories.map((item) => item.category_id)
  );

  grievanceHistory.forEach((grievance) => {
    if (!categoryIds.has(grievance.category_id)) {
      errors.push(
        `Grievance ${grievance.grievance_id}: Invalid category reference`
      );
    }

    if (!departmentIds.has(grievance.department_id)) {
      errors.push(
        `Grievance ${grievance.grievance_id}: Invalid department reference`
      );
    }
  });

  return {
    valid: errors.length === 0,
    errors,
  };
};

module.exports = { validateAllData };
