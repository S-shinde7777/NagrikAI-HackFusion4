Promise.all([
  import("@opentelemetry/sdk-node"),
  import("@langfuse/otel")
])
  .then(([otel, langfuse]) => {
    console.log({
      NodeSDK: typeof otel.NodeSDK,
      LangfuseSpanProcessor: typeof langfuse.LangfuseSpanProcessor,
    });
  })
  .catch(console.error);
