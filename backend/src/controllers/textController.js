const crypto = require("crypto");
const Grievance = require("../models/Grievance");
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
      policy_answers = {},
      idempotency_key: bodyIdempotencyKey = null,
    } = req.body;

    const idempotencyKey =
      (req.headers["idempotency-key"] && String(req.headers["idempotency-key"]).trim()) ||
      (bodyIdempotencyKey && String(bodyIdempotencyKey).trim()) ||
      null;

    // EXT-05: Idempotent replay check — prevents duplicate grievance creation on retry
    if (idempotencyKey) {
      const existing = await Grievance.findOne({ idempotency_key: idempotencyKey }).lean();
      if (existing) {
        return res.status(200).json({
          success: true,
          idempotent_replay: true,
          message: "Existing grievance returned for duplicate submission retry.",
          grievance: {
            grievance_id: existing.grievance_id,
            status: existing.status,
            citizen_confirmed: existing.citizen_confirmed,
            human_review_required: existing.human_review_required,
            policy_version: existing.policy_version || "V1",
            department_id: existing.assigned_department_id || existing.department_id,
            sla_days: existing.sla_days,
            missing_required_fields: existing.missing_required_fields || [],
            adversarial_detected: existing.adversarial_detected === true,
            draft_resume_token: existing.draft_resume_token || null,
            intake: {
              summary: existing.ai_summary,
              sentiment: existing.sentiment,
              urgency: existing.priority,
              clarification_required: existing.clarification_required,
              clarification_question: existing.clarification_question,
            },
            classification: {
              category_id: existing.category_id,
              subcategory: existing.subcategory,
              confidence: existing.category_confidence,
            },
          },
        });
      }
    }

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

    const draftResumeToken = crypto.randomBytes(12).toString("hex");

    const grievanceResult = await processGrievanceDraft({
      complaint_text: complaint_text.trim(),
      language,
      intake_channel: "TEXT",
      broad_location_taluka:
        broad_location_taluka?.trim() || null,
      broad_location_locality:
        broad_location_locality?.trim() || null,
      policy_answers: policy_answers && typeof policy_answers === "object" ? policy_answers : {},
      idempotency_key: idempotencyKey,
      draft_resume_token: draftResumeToken,
    });

    return res.status(200).json({
      success: true,
      idempotent_replay: false,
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
