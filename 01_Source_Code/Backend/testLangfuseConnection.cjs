require("dotenv").config();

console.log("\n===== LANGFUSE CONFIG CHECK =====");

console.log("Public key present:", Boolean(process.env.LANGFUSE_PUBLIC_KEY));
console.log("Secret key present:", Boolean(process.env.LANGFUSE_SECRET_KEY));
console.log("Base URL:", process.env.LANGFUSE_BASE_URL || "NOT SET");

fetch(process.env.LANGFUSE_BASE_URL || "https://cloud.langfuse.com")
  .then((response) => {
    console.log("HTTPS connection:", response.status);
  })
  .catch((error) => {
    console.log("HTTPS connection failed:", error.cause?.code || error.message);
  });
