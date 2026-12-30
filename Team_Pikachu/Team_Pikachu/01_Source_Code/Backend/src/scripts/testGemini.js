
require("dotenv").config();

const {
  generateAIResponse,
} = require("../config/geminiClient");

const testGemini = async () => {
  try {
    console.log("Connecting to Gemini AI...");

    const result = await generateAIResponse({
      systemInstruction:
        "You are NagrikAI, an AI assistant for a civic grievance redressal system. Respond accurately and concisely.",
      prompt:
        "A citizen reports that garbage has not been collected from their locality for five days. Summarize this complaint in one professional sentence. This is synthetic demo data.",
      temperature: 0.2,
    });

    console.log("\n✅ Gemini API connected!");
    console.log("Model:", result.model);
    console.log("AI Response:", result.text);
  } catch (error) {
    console.error("\n❌ Gemini API test failed:");
    console.error(error.message);
    process.exitCode = 1;
  }
};

testGemini();
