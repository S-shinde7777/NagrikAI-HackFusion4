const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");

const { validateAllData } = require("./dataValidator");

const DATA_PATH = path.join(__dirname, "../../../data/raw");

const loadCSV = (fileName) => {
  return new Promise((resolve, reject) => {
    const results = [];

    fs.createReadStream(path.join(DATA_PATH, fileName))
      .pipe(
        csv({
          mapHeaders: ({ header }) => header.replace(/^\uFEFF/, "").trim(),
        }),
      )
      .on("data", (row) => {
        results.push(row);
      })
      .on("end", () => {
        resolve(results);
      })
      .on("error", (error) => {
        reject(error);
      });
  });
};

const loadAllData = async () => {
  const [categories, departments, grievanceHistory] = await Promise.all([
    loadCSV("grievance_category_master.csv"),
    loadCSV("department_directory.csv"),
    loadCSV("mock_grievance_history.csv"),
  ]);

  const data = {
    categories,
    departments,
    grievanceHistory,
  };

  // Validate all datasets before returning them
  const validation = validateAllData(data);

  if (!validation.valid) {
    console.error("DATA VALIDATION FAILED:");
    validation.errors.forEach((error) => {
      console.error("❌", error);
    });

    throw new Error("Dataset validation failed");
  }

  console.log("✅ All datasets passed validation!");

  return data;
};

module.exports = { loadAllData };
