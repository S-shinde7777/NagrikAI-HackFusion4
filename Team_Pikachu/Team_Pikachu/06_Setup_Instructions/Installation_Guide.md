# NagrikAI — Installation Guide

This guide explains how to set up and run **NagrikAI** locally from the `Team_Pikachu/` submission folder.

---

## 1. Prerequisites

- **Node.js:** v20+ recommended (verified on Node.js v24.12.0)
- **npm:** v10+ (bundled with Node.js)
- **MongoDB:** Local MongoDB instance or MongoDB Atlas cluster
- **Google Gemini API Key:** Required for live AI agent analysis, classification, RAG summarization, and voice transcription
- **Modern Browser:** Chrome or Edge (recommended for speech-to-text microphone input)

---

## 2. Backend Setup

1. Open a terminal and navigate to the backend folder:
   ```bash
   cd Team_Pikachu/01_Source_Code/Backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create your `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Fill in the required variables described in `Environment_Configuration.md`:
   - `PORT=5000`
   - `MONGODB_URI=<your-mongodb-connection-string>`
   - `GEMINI_API_KEY=<your-gemini-api-key>`
   - `GEMINI_MODEL=gemini-3.5-flash-lite` (or your enabled Gemini model)
   - `JWT_SECRET=<strong-random-secret>`
   - Optional Langfuse keys (`LANGFUSE_SECRET_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_BASE_URL`)

4. **(Optional) Seed the database with V1 reference data:**
   ```bash
   node src/scripts/seedDatabase.js
   ```
   This seeds `departments`, `categories`, and synthetic historical cases from `data/raw/`.

5. **(Optional) Create an Admin account:**
   ```bash
   node src/scripts/createAdmin.js
   ```
   Follow the interactive prompts in the terminal.

6. Start the backend development server:
   ```bash
   npm run dev
   ```
   The API server starts on `http://localhost:5000`. Verify via:
   ```bash
   curl http://localhost:5000/api/health
   ```

---

## 3. Frontend Setup

1. Open a **second terminal** and navigate to the frontend folder:
   ```bash
   cd Team_Pikachu/01_Source_Code/Frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create your `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Set:
   ```env
   VITE_API_URL=http://localhost:5000
   ```

4. Start the Vite dev server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

---

## 4. Running Automated Tests & Checks

### Extension & Policy Verification Suite (No DB / No AI Keys Needed)
```bash
cd Team_Pikachu/01_Source_Code/Backend
node src/scripts/testAllSevenExtensions.js
```

### Frontend Production Build & Lint
```bash
cd Team_Pikachu/01_Source_Code/Frontend
npm run build
npm run lint
```

---

## 5. Production Build Preview (Frontend)

```bash
cd Team_Pikachu/01_Source_Code/Frontend
npm run build
npm run preview
```

---

## 6. Troubleshooting

| Issue | Solution |
| --- | --- |
| `MongoDB connection failed` | Verify `MONGODB_URI` in `Backend/.env`, IP allowlist (Atlas), or that local `mongod` is running. |
| `GEMINI_API_KEY is missing` | Add a valid Gemini API key to `Backend/.env` and restart the backend. |
| `Langfuse keys missing. Observability disabled.` | Safe to ignore; Langfuse is optional and the backend continues normally. |
| Policy folder not found in `ExtensionsHub` | Ensure `data/policy_updates/` is present relative to `backend/src/controllers/` (when running from the project root, `data/` sits beside `backend/` and `frontend/`). |
| CORS or network error on frontend | Confirm backend is running on port 5000 and `VITE_API_URL=http://localhost:5000` in `Frontend/.env`. |
