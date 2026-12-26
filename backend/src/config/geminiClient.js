
const { GoogleGenAI } = require("@google/genai");

const MAX_RETRIES = 2;
const INITIAL_RETRY_DELAY_MS = 1000;

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing from environment variables.");
  }

  return new GoogleGenAI({
    apiKey,
  });
};

const isRetryableError = (error) => {
  const status = Number(error?.status || error?.code);

  return [429, 500, 502, 503, 504].includes(status);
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

  let lastError;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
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
    } catch (error) {
      lastError = error;

      const shouldRetry =
        isRetryableError(error) &&
        attempt < MAX_RETRIES;

      if (!shouldRetry) {
        throw error;
      }

      const delay =
        INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt);

      console.warn(
        `Gemini temporary failure (${error.status || error.code}). ` +
        `Retrying attempt ${attempt + 1}/${MAX_RETRIES} ` +
        `after ${delay}ms.`
      );

      await sleep(delay);
    }
  }

  throw lastError;
};

module.exports = {
  generateAIResponse,
};
