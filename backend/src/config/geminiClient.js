
const { GoogleGenAI } = require("@google/genai");

const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 25000;

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is missing from environment variables.");
    err.status = 500;
    err.nonRetryable = true;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
  });
};

const isRetryableError = (error) => {
  if (error?.nonRetryable === true) {
    return false;
  }

  const status = Number(error?.status || error?.code);

  if ([429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  const code = String(error?.code || "").toUpperCase();
  if (["ECONNRESET", "ETIMEDOUT", "ECONNABORTED", "ENOTFOUND", "EAI_AGAIN"].includes(code)) {
    return true;
  }

  const name = String(error?.name || "");
  if (name === "AbortError" || name === "TimeoutError") {
    return true;
  }

  const msg = String(error?.message || "").toLowerCase();
  if (
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("fetch failed") ||
    msg.includes("network") ||
    msg.includes("overloaded") ||
    msg.includes("unavailable") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("503") ||
    msg.includes("429")
  ) {
    return true;
  }

  return false;
};

const withTimeout = async (promise, timeoutMs) => {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const timeoutError = new Error(
            `Gemini API request timed out after ${timeoutMs}ms.`
          );
          timeoutError.name = "TimeoutError";
          timeoutError.code = "ETIMEDOUT";
          reject(timeoutError);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const generateAIResponse = async ({
  prompt,
  systemInstruction = "You are an assistant for NagrikAI.",
  temperature = 0.2,
  timeoutMs = REQUEST_TIMEOUT_MS,
}) => {
  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    const err = new Error("A valid prompt is required.");
    err.nonRetryable = true;
    throw err;
  }

  const ai = getGeminiClient();

  const model =
    process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  let lastError;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            temperature,
          },
        }),
        timeoutMs
      );

      const text = typeof response?.text === "string" ? response.text.trim() : "";

      if (!text) {
        const emptyError = new Error("Gemini API returned an empty response.");
        emptyError.status = 502;
        throw emptyError;
      }

      return {
        text,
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

      // Exponential backoff with small jitter to avoid thundering herd
      const baseDelay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * 250);
      const delay = baseDelay + jitter;

      console.warn(
        `Gemini temporary failure (${error.status || error.code || error.name || "ERROR"}). ` +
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
