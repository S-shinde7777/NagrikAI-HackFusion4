
const Grievance = require("../models/Grievance");

const {
  reprocessClarifiedGrievance,
} = require("../services/clarificationService");

const submitClarification = async (req, res) => {
  try {
    const { grievance_id } = req.params;
    const { clarification_response } = req.body;

    // Validate response.
    if (
      typeof clarification_response !== "string" ||
      clarification_response.trim().length < 3
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid clarification response.",
      });
    }

    if (clarification_response.trim().length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Clarification response cannot exceed 2000 characters.",
      });
    }

    // Find existing grievance.
    const grievance = await Grievance.findOne({ grievance_id });

    if (!grievance) {
      return res.status(404).json({
        success: false,
        message: "Grievance not found.",
      });
    }

    // Verify clarification eligibility.
    if (
      grievance.status !== "DRAFT" ||
      grievance.citizen_confirmed ||
      !grievance.clarification_required
    ) {
      return res.status(409).json({
        success: false,
        message: "This grievance is not awaiting clarification.",
      });
    }

    if (grievance.clarification_attempts >= 3) {
      return res.status(429).json({
        success: false,
        message: "Maximum clarification attempts reached.",
      });
    }

    // AI reprocessing and database update happen in the service.
    const result = await reprocessClarifiedGrievance(
      grievance,
      clarification_response
    );

    return res.status(200).json({
      success: true,
      message: "Clarification processed successfully.",
      grievance_id: result.grievance_id,
      status: result.status,
      citizen_confirmed: result.citizen_confirmed,
      human_review_required: result.human_review_required,
      clarification_required:
        result.grievance.clarification_required,
      clarification_question:
        result.grievance.clarification_question,
      trace_id: result.trace_id,
    });
  } catch (error) {
    console.error("Submit clarification error:", error);

    if (error.message === "Grievance is no longer awaiting clarification.") {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    if (error.message === "Maximum clarification attempts reached.") {
      return res.status(429).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to process clarification.",
    });
  }
};

module.exports = {
  submitClarification,
};
