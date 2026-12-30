
const {
  transcribeAudio,
} = require("../services/voiceTranscriptionService");

const {
  processGrievanceDraft,
} = require("../orchestrator/grievanceOrchestrator");

const ALLOWED_LANGUAGES = [
  "English",
  "Hindi",
  "Marathi",
  "Other",
];

const processVoiceGrievance = async (req, res) => {
  try {
    // Step 1: Validate uploaded audio
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: "Audio recording is required.",
      });
    }

    // Step 2: Normalize browser MIME type
    const mimeType = req.file.mimetype
      ?.split(";")[0]
      ?.trim()
      ?.toLowerCase();

    // Step 3: Read optional language preference
    const language = req.body.language || "Other";

    if (!ALLOWED_LANGUAGES.includes(language)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported language selection.",
      });
    }

    // Step 4: Transcribe audio using Gemini
    const transcription = await transcribeAudio({
      audioBuffer: req.file.buffer,
      mimeType,
    });

    const complaintText = transcription.transcript.trim();

    // Step 5: Validate transcription
    if (complaintText.length < 10) {
      return res.status(400).json({
        success: false,
        message:
          "The recorded complaint is too short. Please record it again.",
      });
    }

    // Step 6: Run the existing grievance AI pipeline
    const grievanceResult = await processGrievanceDraft({
      complaint_text: complaintText,
      language,
      intake_channel: "VOICE",
      broad_location_taluka:
        typeof req.body.broad_location_taluka === "string"
          ? req.body.broad_location_taluka.trim() || null
          : null,
      broad_location_locality:
        typeof req.body.broad_location_locality === "string"
          ? req.body.broad_location_locality.trim() || null
          : null,
    });

    // Step 7: Return transcription and grievance analysis
    return res.status(200).json({
      success: true,
      message: "Voice grievance processed successfully.",

      transcription: {
        transcript: complaintText,
        model: transcription.model,
      },

      grievance: grievanceResult,
    });
  } catch (error) {
    console.error(
      "Voice grievance processing failed:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message:
        "Voice grievance processing failed. Please try again.",
    });
  }
};

module.exports = {
  processVoiceGrievance,
};
