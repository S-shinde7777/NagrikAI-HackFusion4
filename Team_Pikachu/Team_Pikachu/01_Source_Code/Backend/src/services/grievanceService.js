
const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");

const {
  generateGrievanceId,
  generateTraceId,
} = require("./idGenerator");

const createGrievanceDraft = async ({
  complaint_text,
  language = "Other",
  intake_channel = "WEB",
  broad_location_taluka = null,
  broad_location_locality = null,
}) => {
  if (
    typeof complaint_text !== "string" ||
    complaint_text.trim().length < 10
  ) {
    throw new Error(
      "Complaint must contain at least 10 characters."
    );
  }

  const allowedLanguages = [
    "English",
    "Hindi",
    "Marathi",
    "Other",
  ];

  const allowedChannels = [
  "WEB",
  "WHATSAPP",
  "VOICE",
  "TEXT",
];

  if (!allowedLanguages.includes(language)) {
    throw new Error("Unsupported complaint language.");
  }

  if (!allowedChannels.includes(intake_channel)) {
    throw new Error("Unsupported intake channel.");
  }

  const grievanceId = generateGrievanceId();
  const traceId = generateTraceId();

  const grievance = await Grievance.create({
    grievance_id: grievanceId,
    complaint_text: complaint_text.trim(),
    language,
    intake_channel,
    broad_location_taluka,
    broad_location_locality,
    citizen_confirmed: false,
    status: "DRAFT",
    human_review_required: true,
    human_review_reason: "AWAITING_AI_ANALYSIS_AND_CITIZEN_CONFIRMATION",
    data_origin: "SYNTHETIC_DEMO",
  });

  try {
    await AuditLog.create({
      actor_type: "SYSTEM",
      action: "GRIEVANCE_DRAFT_CREATED",
      entity_type: "GRIEVANCE",
      entity_id: grievance.grievance_id,
      decision_summary:
        "A grievance draft was created. AI analysis and citizen confirmation are pending.",
      action_status: "SUCCESS",
      trace_id: traceId,
      metadata: {
        intake_channel,
        language,
      },
    });
  } catch (error) {
    await Grievance.deleteOne({
      _id: grievance._id,
    });

    throw error;
  }

  return {
    grievance_id: grievance.grievance_id,
    status: grievance.status,
    citizen_confirmed: grievance.citizen_confirmed,
    trace_id: traceId,
  };
};

module.exports = {
  createGrievanceDraft,
};
