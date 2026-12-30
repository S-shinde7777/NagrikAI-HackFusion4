# NagrikAI — Screenshot Index (`03_Demo/Screenshots/`)

All screenshots in this folder are **genuine captures** from the live running NagrikAI application (`http://localhost:5173` connected to `http://localhost:5000`). No UI states, statistics, or AI responses were mocked or fabricated.

---

## Captured Screenshot Files Present in This Folder

| Filename | Page / URL | What It Demonstrates | Status |
| --- | --- | --- | --- |
| `01_home_public_capabilities_live.png` | `http://localhost:5173/` (Capabilities section) | Live Home page showing the 6 NagrikAI capability cards: Multilingual Assistance, Agentic AI Processing, Human Review & Safety, Similar Case Detection, SLA Monitoring, and Transparent AI Actions. | **SAVED** (92,702 bytes) |

---

## Additional Live Pages Verified by Browser Session (Manual Save Needed for Image Files)

During the automated browser verification session, the following live pages were visited on `http://localhost:5173` and verified without errors, though sandbox isolation prevented copying intermediate screenshot files directly into this folder from the browser subagent's private directory:

- **Home Hero & Public Dashboard (`http://localhost:5173/`):** Displayed live non-zero counts from the backend — **11 Total Grievances**, **5 Pending Grievances**, **5 Resolved Grievances**, **50% Resolution Rate**.
- **Citizen Grievance Assistant (`http://localhost:5173/complaint`):** Showed English/Marathi/Hindi language selector, **`Backend connected`** indicator, Taluka/Locality inputs, Voice button, and Draft Preview panel.
- **Track Complaint (`http://localhost:5173/track`):** Showed grievance reference lookup (`NAG-XXXXXX-XXXX`) and Processing Trace UUID lookup.
- **Public AI Trace Viewer (`http://localhost:5173/trace`):** Showed UUID input and `Inspect Trace` button.
- **Login Page (`http://localhost:5173/login`):** Showed Citizen/Officer/Admin role selector with email/password sign-in.

---

## Screenshots Requiring Manual Capture (Authenticated Portals)

The following routes redirected to `/login` when unauthenticated (confirming `ProtectedRoute` RBAC enforcement works). Log in locally with your own existing Officer/Admin accounts and capture screenshots manually into this folder:

1. **Admin Dashboard (`/admin`):** Overview metrics, SLA alerts, officer management.
2. **Admin Human Review Queue (`/admin` → Human Review tab):** Pending sensitive / low-confidence cases.
3. **Admin Resolution Approval (`/admin` → Resolution Review tab):** Approve/reject submitted officer resolutions.
4. **Officer Dashboard (`/officer`):** Department-scoped work order queue.
5. **Officer Grievance Handling & Resolution Submission (`/officer`):** Accepting, starting, and submitting resolution notes.
6. **Extensions Hub (`/admin` & `/officer` → Extensions tabs):**
   - EXT-01 Live Policy (V2/V3/V4 activation & invalid V3 rejection)
   - EXT-02 Adversarial Input Logs
   - EXT-03 Department Dependencies & Hand-off Loops
   - EXT-04 Field Verification & Anti-Spoofing (before/after upload)
   - EXT-05 Silent Citizens & Pending Drafts
   - EXT-06 Recurring Hotspots
   - EXT-07 Escalation Timeline & Simulated Clock
7. **Live Citizen AI Analysis & Tracking Example:** A real grievance submission, its AI classification preview, and its tracking/trace timeline.
