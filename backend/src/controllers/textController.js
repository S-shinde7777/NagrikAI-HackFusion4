const {
  processGrievanceDraft,
} = require("../orchestrator/grievanceOrchestrator");

const ALLOWED_LANGUAGES = [
  "English",
  "Hindi",
  "Marathi",
  "Other",
];

const processTextGrievance = async (req, res) => {
  try {
    const {
      complaint_text,
      language = "Other",
      broad_location_taluka = null,
      broad_location_locality = null,
    } = req.body;

    if (
      typeof complaint_text !== "string" ||
      complaint_text.trim().length < 10
    ) {
      return res.status(400).json({
        success: false,
        message: "Complaint must contain at least 10 characters.",
      });
    }

    if (!ALLOWED_LANGUAGES.includes(language)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported language selection.",
      });
    }

    if (
      broad_location_taluka !== null &&
      typeof broad_location_taluka !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid taluka value.",
      });
    }

    if (
      broad_location_locality !== null &&
      typeof broad_location_locality !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid locality value.",
      });
    }

    const grievanceResult = await processGrievanceDraft({
      complaint_text: complaint_text.trim(),
      language,
      intake_channel: "TEXT",
      broad_location_taluka:
        broad_location_taluka?.trim() || null,
      broad_location_locality:
        broad_location_locality?.trim() || null,
    });

    return res.status(200).json({
      success: true,
      message: "Text grievance processed successfully.",
      grievance: grievanceResult,
    });
  } catch (error) {
    console.error(
      "Text grievance processing failed:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message:
        "Text grievance processing failed. Please try again.",
    });
  }
};

module.exports = {
  processTextGrievance,
};
