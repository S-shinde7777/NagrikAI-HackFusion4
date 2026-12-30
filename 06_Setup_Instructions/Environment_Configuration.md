# NagrikAI — Environment Configuration

> **Security Notice:** Never commit real `.env` files, API keys, passwords, JWT secrets, or MongoDB credentials to GitHub or include them in submission archives. Use `.env.example` templates only.

---

## Backend Environment Variables (`01_Source_Code/Backend/.env`)

Template file: `01_Source_Code/Backend/.env.example`

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Port on which the Express API server listens. |
| `MONGODB_URI` | **Yes** | — | MongoDB connection string (local `mongodb://127.0.0.1:27017/nagrikai` or MongoDB Atlas URI). |
| `GEMINI_API_KEY` | **Yes** (for live AI) | — | Google Gemini API key used by `@google/genai` in `geminiClient.js` and `voiceTranscriptionService.js`. |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model ID used for intake, classification, RAG, and agent reasoning. |
| `GEMINI_TIMEOUT_MS` | No | `25000` | Optional request timeout (ms) for Gemini API calls. |
| `JWT_SECRET` | **Yes** | — | Secret key used to sign and verify JWT tokens for `ADMIN` and `OFFICER` authentication. |
| `LANGFUSE_PUBLIC_KEY` | No | — | Optional Langfuse public key for OpenTelemetry/Langfuse tracing. |
| `LANGFUSE_SECRET_KEY` | No | — | Optional Langfuse secret key. If either key is missing, observability disables gracefully. |
| `LANGFUSE_BASE_URL` | No | `https://cloud.langfuse.com` | Optional Langfuse endpoint URL (for EU cloud or self-hosted Langfuse). |
| `NODE_ENV` | No | `development` | Environment label forwarded to Langfuse span processor. |

Example `Backend/.env` (placeholder values only):
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/nagrikai
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
JWT_SECRET=replace_with_a_long_random_secret
LANGFUSE_SECRET_KEY=
LANGFUSE_PUBLIC_KEY=
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

---

## Frontend Environment Variables (`01_Source_Code/Frontend/.env`)

Template file: `01_Source_Code/Frontend/.env.example`

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `http://localhost:5000` | Base URL of the NagrikAI backend server (the Axios client appends `/api`). |

Example `Frontend/.env`:
```env
VITE_API_URL=http://localhost:5000
```

---

## External Credential Summary

- **Required for core runtime:** `MONGODB_URI`, `JWT_SECRET`
- **Required for live AI & voice features:** `GEMINI_API_KEY`
- **Optional:** `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL`
- **Not required for unit/extension verification suite:** `node src/scripts/testAllSevenExtensions.js` runs offline with zero external credentials.
