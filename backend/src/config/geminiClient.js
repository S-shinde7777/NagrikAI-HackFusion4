
const { GoogleGenAI } = require("@google/genai");

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing from environment variables.");
  }

  return new GoogleGenAI({
    apiKey,
  });
};

const generateAIResponse = async ({
  prompt,
  systemInstruction = "You are an assistant for NagrikAI.",
  temperature = 0.2,
}) => {
  if (!prompt || typeof prompt !== "string") {
    throw new Error("A valid prompt is required.");
  }

  const ai = getGeminiClient();

  const model =
    process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      temperature,
    },
  });

  return {
    text: response.text,
    model,
  };
};

module.exports = {
  generateAIResponse,
};
