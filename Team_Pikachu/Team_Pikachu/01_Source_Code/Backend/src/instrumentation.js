
let sdk;
let spanProcessor;
let tracingModule;

const startLangfuse = async () => {
  if (sdk) return sdk;

  const {
    LANGFUSE_PUBLIC_KEY,
    LANGFUSE_SECRET_KEY,
    LANGFUSE_BASE_URL,
  } = process.env;

  if (!LANGFUSE_PUBLIC_KEY || !LANGFUSE_SECRET_KEY) {
    console.warn("Langfuse keys missing. Observability disabled.");
    return null;
  }

  try {
    const [{ NodeSDK }, { LangfuseSpanProcessor }] =
      await Promise.all([
        import("@opentelemetry/sdk-node"),
        import("@langfuse/otel"),
      ]);

    spanProcessor = new LangfuseSpanProcessor({
      publicKey: LANGFUSE_PUBLIC_KEY,
      secretKey: LANGFUSE_SECRET_KEY,
      baseUrl: LANGFUSE_BASE_URL || "https://cloud.langfuse.com",
      environment: process.env.NODE_ENV || "development",
      exportMode: "immediate",
      timeout: 15000,
    });

    sdk = new NodeSDK({
      spanProcessors: [spanProcessor],
    });

    sdk.start();

    console.log("Langfuse observability initialized.");

    return sdk;
  } catch (error) {
    console.error("Langfuse initialization failed:", error.message);
    sdk = null;
    spanProcessor = null;
    throw error;
  }
};

const getLangfuseTracing = async () => {
  if (!process.env.LANGFUSE_PUBLIC_KEY ||
      !process.env.LANGFUSE_SECRET_KEY) {
    return null;
  }

  if (!tracingModule) {
    tracingModule = await import("@langfuse/tracing");
  }

  return tracingModule;
};

const shutdownLangfuse = async () => {
  if (!sdk) return;

  try {
    if (spanProcessor) {
      await spanProcessor.forceFlush();
      console.log("Langfuse telemetry flushed.");
    }
  } finally {
    await sdk.shutdown();
    sdk = null;
    spanProcessor = null;
    tracingModule = null;
    console.log("Langfuse observability shut down.");
  }
};

module.exports = {
  startLangfuse,
  getLangfuseTracing,
  shutdownLangfuse,
};
