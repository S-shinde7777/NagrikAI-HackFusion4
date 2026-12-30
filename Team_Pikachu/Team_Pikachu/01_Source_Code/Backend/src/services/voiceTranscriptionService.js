
const { GoogleGenAI } = require("@google/genai");

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  return new GoogleGenAI({ apiKey });
};

const transcribeAudio = async ({
  audioBuffer,
  mimeType,
  languageCodes = [],
}) => {
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    throw new Error("Valid audio data is required.");
  }

  if (!mimeType || typeof mimeType !== "string") {
    throw new Error("Valid audio MIME type is required.");
  }

  const supportedMimeTypes = [
    "audio/webm",
    "audio/wav",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/ogg",
    "audio/flac",
    "audio/aac",
    "audio/x-m4a",
  ];

  if (!supportedMimeTypes.includes(mimeType)) {
    throw new Error("Unsupported audio format.");
  }

  if (
    !Array.isArray(languageCodes) ||
    !languageCodes.every((code) => typeof code === "string")
  ) {
    throw new Error("Invalid language codes.");
  }

  const ai = getGeminiClient();

  const audioBase64 = audioBuffer.toString("base64");

  const languageInstruction =
    languageCodes.length > 0
      ? `Expected language hints: ${languageCodes.join(", ")}.`
      : "Automatically identify the spoken language.";

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",

    contents: [
      {
        role: "user",
        parts: [
          {
            text: [
              "Transcribe the attached audio recording accurately.",
              "Return only the spoken words as a transcript.",
              "Preserve the original spoken language and script.",
              "Do not translate, summarize, explain, or add commentary.",
              languageInstruction,
            ].join(" "),
          },
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
        ],
      },
    ],
  });

  const transcript = response.text?.trim();

  if (!transcript) {
    throw new Error(
      "Audio transcription returned an empty result."
    );
  }

  return {
    transcript,
    detectedLanguage: null,
    model: "gemini-3.5-flash-lite",
  };
};

module.exports = {
  transcribeAudio,
};
