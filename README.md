# NagrikAI — Intelligent Grievance Redressal System

**Team:** Team Pikachu  
**Hackathon:** HackFusion 4.0  
**Scenario:** Synthetic Nanded district grievance redressal demo (all records, departments, SLAs, and webhook URLs are synthetic placeholders).

NagrikAI is a full-stack, multi-agent grievance redressal platform with policy-aware routing, human-in-the-loop safety, multilingual citizen intake, public traceability, SLA monitoring, and live implementations of all seven HackFusion 4.0 problem statement extensions.

---

## Key Features

- **Multilingual Citizen Portal (`/complaint`):** Submit grievances in English, Hindi, or Marathi via text or browser speech recognition, with draft preview, clarification flow, and citizen confirmation before submission.
- **Voice Processing Pipeline (`/api/grievances/voice`):** Multer audio upload with Gemini-powered transcription (`voiceTranscriptionService.js`).
- **Multi-Agent Orchestration (`grievanceOrchestrator.js`):**
  - `IntakeAgent` — Language, sentiment, urgency, and clarification detection.
  - `ClassificationAgent` — Category and subcategory classification against the active master table.
  - `PolicySafetyAgent` — Enforces `sensitive`, `identity_hiding`, and `auto_resolution_allowed` flags from the category master.
  - `RAGAgent` — Retrieves historical grievances for supporting evidence (never auto-closes protected cases).
  - `DuplicateDetectionAgent` — Flags potential duplicate complaints for human review.
  - `AutonomousActionAgent` — Creates mock department work orders when permitted by policy.
  - `PredictiveIntelligenceAgent` — Analyzes SLA pressure and predictive risk for admins.
- **Human-in-the-Loop Governance:**
  - Admin Human Review Queue (`/api/admin/human-reviews`) for sensitive, low-confidence, or identity-hidden cases.
  - Duplicate Group Review (`/api/admin/duplicate-groups`).
  - Resolution Review & Approval (`/api/resolution-review/*`).
- **Citizen Tracking & Public Traceability (`/track`, `/trace/:traceId`):**
  - Real-time status lookup, SLA due dates, audit trace timeline with PII redaction, and citizen dispute/reopen flow.
- **Role-Based Portals (`/login`, `/admin`, `/officer`):**
  - JWT + bcryptjs authentication with strict `ADMIN` and `OFFICER` role and department isolation.
- **Observability:** Optional Langfuse + OpenTelemetry instrumentation (`@langfuse/otel`, `@langfuse/tracing`, `@opentelemetry/sdk-node`). Fails gracefully if Langfuse keys are not configured.
Trace links:- 1.https://cloud.langfuse.com/project/cmy4cztk30asdad0eugma4g6p/traces/8268ab23eec44f06dd7b0d636c848ebe?observation=fc2734f6efb55a04
2.https://cloud.langfuse.com/project/cmy4cztk30asdad0eugma4g6p/traces/8268ab23eec44f06dd7b0d636c848ebe?observation=5ab86228564e4327

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Lucide React |
| **Backend** | Node.js, Express 5, Mongoose 9, JWT, bcryptjs, Multer, csv-parser, dotenv |
| **Database** | MongoDB (12 Mongoose models including `PolicySnapshot`, `DepartmentTask`, `FieldEvidence`, `HotspotRecommendation`, `SLAAlert`, `AuditLog`) |
| **AI & LLM** | Google Gemini via `@google/genai` (configurable `GEMINI_MODEL`, default `gemini-3.5-flash-lite`) with timeout and exponential backoff retry |
| **Observability** | Langfuse (`@langfuse/otel`, `@langfuse/tracing`) + OpenTelemetry Node SDK (optional) |

---

## HackFusion 4.0 Seven Extensions Status

| ID | Extension | Status | Primary Implementation |
| --- | --- | --- | --- |
| **EXT-01** | Live Policy and Schema Changes | **COMPLETE** | `livePolicyService.js`, `PolicySnapshot.js`, `/api/extensions/policies/*`, `ExtensionsHub.jsx` (validates V2/V3/V4, rejects all 4 `invalid_V3` files atomically, idempotent activation, live open-case re-evaluation) |
| **EXT-02** | Adversarial Inputs & Prompt Injection | **COMPLETE** | `promptInjectionGaurd.js`, `grievanceOrchestrator.js`, `traceRoutes.js`, `/api/extensions/security/adversarial-logs` (sanitizes malicious clauses, preserves genuine complaint, logs blocks, masks PII) |
| **EXT-03** | Department Dependencies & Hand-off Loops | **COMPLETE** | `extensionServices.js`, `DepartmentTask.js`, `/api/extensions/tasks/*`, `ExtensionsHub.jsx` (parallel vs dependent tasks, blocks Road until Pipe completes, detects A→B→A loop and alerts senior officer) |
| **EXT-04** | Field Verification & Anti-Spoofing | **PARTIAL** | `extensionServices.js`, `FieldEvidence.js`, `/api/extensions/evidence/*`, `ExtensionsHub.jsx` (SHA-256 hash comparison, timestamp chronology, location match, uncertain vs suspicious separation, mandatory human review; perceptual crop/blur detection is not implemented) |
| **EXT-05** | Silent Citizens & Poor Connectivity | **COMPLETE** | `CitizenChat.jsx`, `extensionServices.js`, `/api/extensions/drafts/:grievanceId/resume`, `/api/extensions/silent-citizens/*` (offline pending queue in `localStorage` with idempotency key, draft resume, silence reminder & urgent flagging; silence never auto-closes) |
| **EXT-06** | Recurring Hotspots & Possible Root Causes | **COMPLETE** | `extensionServices.js`, `HotspotRecommendation.js`, `/api/extensions/hotspots/*`, `ExtensionsHub.jsx` (distinguishes <=7-day duplicate reports from >=30-day recurring hotspots, cites case IDs, notes uncertainty, proposes preventive inspection) |
| **EXT-07** | Reopening & Escalating Missed Deadlines | **COMPLETE** | `extensionServices.js`, `/api/extensions/grievances/:grievanceId/dispute`, `/api/extensions/escalations/*`, `TrackComplaint.jsx` (citizen dispute reopens same ID, single-trigger idempotent escalation `DUTY_OFFICER → SUPERVISOR → SENIOR_OFFICER → HUMAN_INTERVENTION`, simulated clock support) |

---

## Architecture Overview

See [Architecture_Diagram.png](./Architecture_Diagram.png) and [Project_Overview.pdf](./Project_Overview.pdf) in `02_Documentation/`.

Core API route groups mounted in `backend/src/server.js`:
- `/api/health` — Backend health check
- `/api` — Data/policy CSV endpoints (`dataRoutes.js`)
- `/api/grievances` — Text, voice, confirm, clarification, and tracking (`grievanceRoutes.js`)
- `/api/auth` — Authentication (`authRoutes.js`)
- `/api/admin` — Officer management, duplicate groups, human review queue (`adminRoutes.js`)
- `/api/officer` — Department work orders (`officerRoutes.js`)
- `/api/resolution-review` — Pending resolutions, history, approve/reject (`resolutionReviewRoutes.js`)
- `/api/sla` — SLA overview, alerts, monitoring, predictive analysis (`slaRoutes.js`)
- `/api/trace` — Public PII-redacted AI trace viewer (`traceRoutes.js`)
- `/api/public` — Privacy-filtered public dashboard (`publicDashboardRoutes.js`)
- `/api/extensions` — All seven HackFusion 4.0 extensions (`extensionRoutes.js`)

---

## Submission Structure

```text
Team_Pikachu/
├── 01_Source_Code/
│   ├── Frontend/          # React + Vite frontend (no node_modules, dist, or .env)
│   ├── Backend/           # Express + MongoDB + Agents backend (no node_modules or .env)
│   ├── Database/          # Mongoose models, db.js, seedDatabase.js, createAdmin.js
│   └── Other_Files/       # .gitignore and dataset guide docs
├── 02_Documentation/
│   ├── README.md
│   ├── Project_Overview.pdf
│   └── Architecture_Diagram.png
├── 03_Demo/
│   └── Screenshots/       # Genuine live application screenshots + index
├── 04_Test_Cases/
│   ├── Test_Cases.pdf
│   └── Sample_Test_Data/  # Raw V1 CSVs + policy_updates (V2, V3, V4, invalid_V3)
├── 05_Presentation/
│   └── Project_Presentation.pptx
└── 06_Setup_Instructions/
    ├── Installation_Guide.md
    ├── Requirements.txt
    └── Environment_Configuration.md
```

---

## Quick Start

For full instructions, see `06_Setup_Instructions/Installation_Guide.md` and `06_Setup_Instructions/Environment_Configuration.md`.

```bash
# Backend
cd 01_Source_Code/Backend
npm install
cp .env.example .env   # Fill in MONGODB_URI, GEMINI_API_KEY, JWT_SECRET
npm run dev

# Frontend (separate terminal)
cd 01_Source_Code/Frontend
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:5000
npm run dev
```

---

## Automated Verification

Run the zero-DB unit & policy verification suite:

```bash
cd 01_Source_Code/Backend
node src/scripts/testAllSevenExtensions.js
```

Expected: `22 passed, 0 failed`.

Frontend build and lint:

```bash
cd 01_Source_Code/Frontend
npm run build
npm run lint
```

---

## Notes & Known Limitations

- **External Credentials Required:** Live AI classification/intake/voice transcription requires a valid `GEMINI_API_KEY`, and database persistence requires `MONGODB_URI`. Langfuse observability is optional.
- **No Real Secrets Included:** All `.env` files, API keys, passwords, and `node_modules` are excluded from the submission package.
- **Synthetic Data Only:** All sample grievance records, departments, contacts, and mock webhooks are fictional HackFusion 4.0 datasets.



Live Link:-https://nagrikai-frontend.onrender.com
