import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Clock3,
  GitBranch,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Upload,
  Bell,
} from "lucide-react";
import api from "../services/api";

const formatDate = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
};

const getErr = (e) =>
  e?.response?.data?.message || e?.message || "Operation failed.";

export default function ExtensionsHub({ mode = "admin", defaultTab = "policies" }) {
  const isAdmin = mode === "admin";
  const tabs = isAdmin
    ? [
        { id: "policies", label: "Live Policy (EXT-01)" },
        { id: "security", label: "Adversarial (EXT-02)" },
        { id: "tasks", label: "Dependencies (EXT-03)" },
        { id: "evidence", label: "Field Evidence (EXT-04)" },
        { id: "silent", label: "Silent Citizens (EXT-05)" },
        { id: "hotspots", label: "Hotspots (EXT-06)" },
        { id: "escalations", label: "Escalations (EXT-07)" },
      ]
    : [
        { id: "tasks", label: "Linked Tasks (EXT-03)" },
        { id: "evidence", label: "Field Evidence (EXT-04)" },
        { id: "escalations", label: "Escalations (EXT-07)" },
      ];

  const [tab, setTab] = useState(tabs.some((t) => t.id === defaultTab) ? defaultTab : tabs[0].id);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // EXT-01 state
  const [policyData, setPolicyData] = useState(null);
  const [validationResult, setValidationResult] = useState(null);

  // EXT-02 state
  const [advData, setAdvData] = useState({ logs: [], flagged_grievances: [] });

  // EXT-03 state
  const [tasks, setTasks] = useState([]);
  const [taskGrievanceId, setTaskGrievanceId] = useState("");
  const [transferTarget, setTransferTarget] = useState({});

  // EXT-04 state
  const [evidenceList, setEvidenceList] = useState([]);
  const [evForm, setEvForm] = useState({
    grievance_id: "",
    before_location: "",
    after_location: "",
    before_timestamp: "",
    after_timestamp: "",
    officer_note: "",
  });
  const [beforeFile, setBeforeFile] = useState(null);
  const [afterFile, setAfterFile] = useState(null);

  // EXT-05 state
  const [silentCases, setSilentCases] = useState([]);
  const [silentClock, setSilentClock] = useState("");

  // EXT-06 state
  const [hotspots, setHotspots] = useState([]);

  // EXT-07 state
  const [escalations, setEscalations] = useState([]);
  const [simClock, setSimClock] = useState("");

  const flash = (msg) => {
    setNotice(msg);
    setError("");
    window.setTimeout(() => setNotice(""), 4500);
  };

  const loadTab = useCallback(async (activeTab) => {
    setError("");
    try {
      if (activeTab === "policies" && isAdmin) {
        const res = await api.get("/extensions/policies");
        setPolicyData(res.data);
      } else if (activeTab === "security" && isAdmin) {
        const res = await api.get("/extensions/security/adversarial-logs");
        setAdvData({ logs: res.data.logs || [], flagged_grievances: res.data.flagged_grievances || [] });
      } else if (activeTab === "tasks") {
        const q = taskGrievanceId.trim() ? `?grievance_id=${encodeURIComponent(taskGrievanceId.trim())}` : "";
        const res = await api.get(`/extensions/tasks${q}`);
        setTasks(res.data.tasks || []);
      } else if (activeTab === "evidence") {
        const res = await api.get("/extensions/evidence");
        setEvidenceList(res.data.evidence || []);
      } else if (activeTab === "silent") {
        const res = await api.get("/extensions/silent-citizens");
        setSilentCases(res.data.cases || []);
      } else if (activeTab === "hotspots") {
        const res = await api.get("/extensions/hotspots");
        setHotspots(res.data.hotspots || []);
      } else if (activeTab === "escalations") {
        const res = await api.get("/extensions/escalations");
        setEscalations(res.data.escalations || []);
      }
    } catch (e) {
      setError(getErr(e));
    }
  }, [isAdmin, taskGrievanceId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTab(tab);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [tab, loadTab]);

  // EXT-01 handlers
  const activateVersion = async (version) => {
    setBusy(true);
    setError("");
    setValidationResult(null);
    try {
      const res = await api.post("/extensions/policies/activate-bundle", { version });
      flash(
        res.data.idempotent
          ? res.data.message
          : `Activated ${version}. Re-evaluated ${res.data.reevaluated_open_cases || 0} open case(s).`
      );
      await loadTab("policies");
    } catch (e) {
      setError(getErr(e));
      if (e?.response?.data?.errors) {
        setValidationResult({ valid: false, errors: e.response.data.errors });
      }
    } finally {
      setBusy(false);
    }
  };

  const testInvalidFile = async (filename) => {
    setBusy(true);
    setError("");
    try {
      await api.post("/extensions/policies/validate-bundle", {
        version: "V3",
        invalid_master_file: filename,
      });
      setValidationResult({ valid: true, errors: [] });
    } catch (e) {
      setValidationResult({
        valid: false,
        filename,
        errors: e?.response?.data?.validation?.errors || [{ reason: getErr(e) }],
      });
      flash(`Rejected invalid file '${filename}'. Active policy unchanged.`);
      await loadTab("policies");
    } finally {
      setBusy(false);
    }
  };

  // EXT-03 handlers
  const createBurstPipeDemo = async () => {
    const gid = taskGrievanceId.trim();
    if (!gid) {
      setError("Enter a parent Grievance ID first.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.post(`/extensions/grievances/${encodeURIComponent(gid)}/tasks`, {
        tasks: [
          {
            task_id: `PIPE-${Date.now().toString(36).toUpperCase()}`,
            title: "Repair Burst Water Pipe",
            department_id: "D002",
            mandatory: true,
            depends_on: [],
          },
          {
            task_id: `ELEC-${Date.now().toString(36).toUpperCase()}`,
            title: "Inspect Streetlight (Parallel)",
            department_id: "D004",
            mandatory: true,
            depends_on: [],
          },
        ],
      });
      const pipeId = res.data.tasks[0].task_id;
      await api.post(`/extensions/grievances/${encodeURIComponent(gid)}/tasks`, {
        tasks: [
          {
            task_id: `ROAD-${Date.now().toString(36).toUpperCase()}`,
            title: "Road Repair (Blocked until pipe fixed)",
            department_id: "D001",
            mandatory: true,
            depends_on: [pipeId],
          },
        ],
      });
      flash("Created burst-pipe parallel & dependent tasks under parent grievance.");
      await loadTab("tasks");
    } catch (e) {
      setError(getErr(e));
    } finally {
      setBusy(false);
    }
  };

  const changeTaskStatus = async (taskId, status) => {
    setBusy(true);
    try {
      const res = await api.patch(`/extensions/tasks/${encodeURIComponent(taskId)}/status`, { status });
      const unlocked = res.data.unlocked_tasks || [];
      flash(`Task ${taskId} → ${status}${unlocked.length ? ` (Unlocked: ${unlocked.join(", ")})` : ""}`);
      await loadTab("tasks");
    } catch (e) {
      setError(getErr(e));
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async (taskId) => {
    const toDept = (transferTarget[taskId] || "").trim();
    if (!toDept) {
      setError("Enter target department ID (e.g. D001, D002).");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/extensions/tasks/${encodeURIComponent(taskId)}/transfer`, {
        to_department_id: toDept,
        reason: "Inter-department hand-off",
        progress_made: false,
      });
      flash(`Task ${taskId} transferred to ${toDept}.`);
      await loadTab("tasks");
    } catch (e) {
      setError(getErr(e));
      await loadTab("tasks");
    } finally {
      setBusy(false);
    }
  };

  // EXT-04 handlers
  const uploadEvidence = async (e) => {
    e.preventDefault();
    if (!evForm.grievance_id.trim()) {
      setError("Grievance ID is required.");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(evForm).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });
      if (beforeFile) fd.append("before_photo", beforeFile);
      if (afterFile) fd.append("after_photo", afterFile);

      const res = await api.post("/extensions/evidence", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      flash(`Evidence ${res.data.evidence.evidence_id} assessed: ${res.data.evidence.assessment.verdict}`);
      setBeforeFile(null);
      setAfterFile(null);
      await loadTab("evidence");
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  };

  const reviewEv = async (evidenceId, review_status) => {
    setBusy(true);
    try {
      await api.patch(`/extensions/evidence/${encodeURIComponent(evidenceId)}/review`, {
        review_status,
        review_note: `Reviewed as ${review_status}`,
      });
      flash(`Evidence ${evidenceId} marked ${review_status}.`);
      await loadTab("evidence");
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  };

  // EXT-05 handlers
  const runSilentScan = async () => {
    setBusy(true);
    try {
      const res = await api.post("/extensions/silent-citizens/scan", {
        simulated_now: silentClock || null,
        reminder_after_hours: 24,
      });
      flash(`Reminder scan complete. ${res.data.reminders_sent} reminder(s) queued. Auto-close remains disabled.`);
      await loadTab("silent");
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  };

  // EXT-06 handlers
  const runHotspotAnalysis = async () => {
    setBusy(true);
    try {
      const res = await api.post("/extensions/hotspots/analyze");
      flash(`Analyzed ${res.data.analyzed_grievances} grievance(s); ${res.data.count} cluster(s) found.`);
      await loadTab("hotspots");
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  };

  const reviewHotspotItem = async (hotspotId, review_status) => {
    setBusy(true);
    try {
      await api.patch(`/extensions/hotspots/${encodeURIComponent(hotspotId)}/review`, {
        review_status,
        review_note: `Admin marked ${review_status}`,
      });
      flash(`Hotspot ${hotspotId} updated to ${review_status}.`);
      await loadTab("hotspots");
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  };

  // EXT-07 handlers
  const runEscCheck = async () => {
    setBusy(true);
    try {
      const res = await api.post("/extensions/escalations/check-sla", {
        simulated_now: simClock || null,
      });
      flash(`Escalation check complete. ${res.data.escalated_count} grievance(s) escalated.`);
      await loadTab("escalations");
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={tab === t.id ? "admin-primary-btn" : "admin-cancel-btn"}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              border: tab === t.id ? "1px solid #0f766e" : "1px solid #cbd5e1",
              background: tab === t.id ? "#0f766e" : "#ffffff",
              color: tab === t.id ? "#ffffff" : "#334155",
            }}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void loadTab(tab)}
          style={{
            marginLeft: "auto",
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: "#fff",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {notice && (
        <div style={{ padding: "10px 14px", borderRadius: 8, background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontSize: 13, fontWeight: 600 }}>
          {notice}
        </div>
      )}
      {error && (
        <div style={{ padding: "10px 14px", borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", fontSize: 13, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* EXT-01 */}
      {tab === "policies" && isAdmin && (
        <section className="admin-panel" style={{ display: "grid", gap: 16 }}>
          <div>
            <h3>Live Policy & Schema Management (No Restart Required)</h3>
            <p>Active Policy Version: <strong>{policyData?.active_version || "V1"}</strong></p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {(policyData?.available_folders || ["V2", "V3", "V4"]).map((ver) => (
              <button
                key={ver}
                disabled={busy}
                onClick={() => void activateVersion(ver)}
                className="admin-primary-btn"
              >
                Activate {ver}
              </button>
            ))}
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Validate Invalid V3 Test Cases (Must Reject & Retain Active Policy):</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {(policyData?.invalid_test_files || []).map((f) => (
                <button
                  key={f}
                  type="button"
                  disabled={busy}
                  onClick={() => void testInvalidFile(f)}
                  style={{
                    padding: "6px 10px",
                    borderRadius: 6,
                    border: "1px solid #fca5a5",
                    background: "#fef2f2",
                    color: "#991b1b",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  Test {f}
                </button>
              ))}
            </div>
          </div>
          {validationResult && !validationResult.valid && (
            <div style={{ padding: 12, borderRadius: 8, background: "#fff7ed", border: "1px solid #fed7aa", fontSize: 12 }}>
              <strong>Rejected Validation Errors ({validationResult.errors.length}):</strong>
              <ul style={{ marginTop: 6, paddingLeft: 18 }}>
                {validationResult.errors.slice(0, 10).map((err, i) => (
                  <li key={i}>
                    {err.file} Row {err.row}: {err.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h4>Snapshot History</h4>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr><th>Version</th><th>Active</th><th>Depts</th><th>Cats</th><th>Rules</th><th>Fields</th><th>Activated At</th></tr>
                </thead>
                <tbody>
                  {(policyData?.snapshots || []).map((s) => (
                    <tr key={s.version}>
                      <td><strong>{s.version}</strong></td>
                      <td>{s.is_active ? "ACTIVE" : "Inactive"}</td>
                      <td>{s.summary?.departments_count ?? 0}</td>
                      <td>{s.summary?.categories_count ?? 0}</td>
                      <td>{s.summary?.local_rules_count ?? 0}</td>
                      <td>{s.summary?.fields_count ?? 0}</td>
                      <td>{formatDate(s.activated_at)}</td>
                    </tr>
                  ))}
                  {!(policyData?.snapshots || []).length && (
                    <tr><td colSpan="7" className="admin-empty">No live snapshots activated yet (currently V1).</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h4>Policy Audit History</h4>
            {(policyData?.audit_logs || []).slice(0, 8).map((l, i) => (
              <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid #e2e8f0", fontSize: 12 }}>
                <strong>{l.action}</strong> ({l.entity_id}) — {l.decision_summary} <span style={{ color: "#64748b" }}>[{formatDate(l.createdAt)}]</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* EXT-02 */}
      {tab === "security" && isAdmin && (
        <section className="admin-panel" style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldAlert size={20} />
            <h3>Adversarial Inputs & Prompt Injection Protection</h3>
          </div>
          <p style={{ fontSize: 13 }}>Complaint text is treated as untrusted input. Malicious instructions are isolated & logged while genuine civic issues proceed safely with PII masked.</p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Grievance ID</th><th>Action</th><th>Result</th><th>Summary</th><th>Timestamp</th></tr></thead>
              <tbody>
                {advData.logs.map((l) => (
                  <tr key={l._id}>
                    <td><strong>{l.entity_id}</strong></td>
                    <td>{l.action}</td>
                    <td>{l.policy_result}</td>
                    <td>{l.decision_summary}</td>
                    <td>{formatDate(l.createdAt)}</td>
                  </tr>
                ))}
                {!advData.logs.length && (
                  <tr><td colSpan="5" className="admin-empty">No adversarial attempts recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* EXT-03 */}
      {tab === "tasks" && (
        <section className="admin-panel" style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <GitBranch size={20} />
            <h3>Department Dependencies & Hand-off Loops</h3>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input
              value={taskGrievanceId}
              onChange={(e) => setTaskGrievanceId(e.target.value)}
              placeholder="Parent Grievance ID (e.g. NAG-...)"
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", minWidth: 240, fontSize: 13 }}
            />
            <button type="button" onClick={() => void loadTab("tasks")} className="admin-primary-btn">Filter</button>
            <button type="button" disabled={busy} onClick={() => void createBurstPipeDemo()} className="admin-primary-btn">
              Create Burst-Pipe Linked Tasks
            </button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Task ID</th><th>Grievance</th><th>Title</th><th>Dept</th><th>Status</th><th>Depends On</th><th>Transfers</th><th>Actions</th></tr></thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.task_id}>
                    <td><strong>{t.task_id}</strong></td>
                    <td>{t.grievance_id}</td>
                    <td>{t.title}</td>
                    <td>{t.department_id}</td>
                    <td>
                      <strong>{t.status}</strong>
                      {t.loop_detected && <div style={{ color: "#b91c1c", fontSize: 11 }}>LOOP ESCALATED</div>}
                    </td>
                    <td>{(t.depends_on || []).join(", ") || "None (Parallel)"}</td>
                    <td>{(t.transfer_history || []).length}</td>
                    <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {t.status !== "COMPLETED" && t.status !== "BLOCKED" && (
                        <button type="button" disabled={busy} onClick={() => void changeTaskStatus(t.task_id, "COMPLETED")} style={{ padding: "4px 8px", fontSize: 11, borderRadius: 6, background: "#0f766e", color: "#fff", border: "none", cursor: "pointer" }}>
                          Complete
                        </button>
                      )}
                      <input
                        placeholder="Dept ID"
                        value={transferTarget[t.task_id] || ""}
                        onChange={(e) => setTransferTarget((p) => ({ ...p, [t.task_id]: e.target.value }))}
                        style={{ width: 68, padding: "4px 6px", fontSize: 11, borderRadius: 6, border: "1px solid #cbd5e1" }}
                      />
                      <button type="button" disabled={busy} onClick={() => void handleTransfer(t.task_id)} style={{ padding: "4px 8px", fontSize: 11, borderRadius: 6, background: "#1e40af", color: "#fff", border: "none", cursor: "pointer" }}>
                        Transfer
                      </button>
                    </td>
                  </tr>
                ))}
                {!tasks.length && (
                  <tr><td colSpan="8" className="admin-empty">No linked tasks found. Enter a grievance ID to create burst-pipe tasks.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* EXT-04 */}
      {tab === "evidence" && (
        <section className="admin-panel" style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Upload size={20} />
            <h3>Field Verification & Anti-Spoofing</h3>
          </div>
          <form onSubmit={uploadEvidence} style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", padding: 12, background: "#f8fafc", borderRadius: 10 }}>
            <input required placeholder="Grievance ID" value={evForm.grievance_id} onChange={(e) => setEvForm({ ...evForm, grievance_id: e.target.value })} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <input placeholder="Before location" value={evForm.before_location} onChange={(e) => setEvForm({ ...evForm, before_location: e.target.value })} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <input placeholder="After location" value={evForm.after_location} onChange={(e) => setEvForm({ ...evForm, after_location: e.target.value })} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <input type="datetime-local" value={evForm.before_timestamp} onChange={(e) => setEvForm({ ...evForm, before_timestamp: e.target.value })} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <input type="datetime-local" value={evForm.after_timestamp} onChange={(e) => setEvForm({ ...evForm, after_timestamp: e.target.value })} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <input placeholder="Officer note" value={evForm.officer_note} onChange={(e) => setEvForm({ ...evForm, officer_note: e.target.value })} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <label style={{ fontSize: 12 }}>Before Photo <input type="file" accept="image/*" onChange={(e) => setBeforeFile(e.target.files?.[0] || null)} /></label>
            <label style={{ fontSize: 12 }}>After Photo <input type="file" accept="image/*" onChange={(e) => setAfterFile(e.target.files?.[0] || null)} /></label>
            <button type="submit" disabled={busy} className="admin-primary-btn">Assess & Upload Evidence</button>
          </form>
          <p style={{ fontSize: 12, color: "#64748b" }}>Note: Missing metadata is treated as uncertainty (request more evidence), NOT proven cheating. AI assessment alone cannot close a grievance.</p>
          <div style={{ display: "grid", gap: 10 }}>
            {evidenceList.map((ev) => (
              <div key={ev.evidence_id} style={{ padding: 12, borderRadius: 10, border: "1px solid #e2e8f0", background: "#fff", fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <strong>{ev.evidence_id} · {ev.grievance_id}</strong>
                  <span>Verdict: <strong>{ev.assessment?.verdict}</strong> · Review: <strong>{ev.review_status}</strong></span>
                </div>
                <div style={{ marginTop: 6, display: "grid", gap: 4, fontSize: 12 }}>
                  {(ev.assessment?.matched || []).map((m, i) => <div key={i} style={{ color: "#065f46" }}>✓ Matched: {m}</div>)}
                  {(ev.assessment?.suspicious || []).map((s, i) => <div key={i} style={{ color: "#b91c1c" }}>⚠ Suspicious: {s}</div>)}
                  {(ev.assessment?.uncertain || []).map((u, i) => <div key={i} style={{ color: "#92400e" }}>? Uncertain: {u}</div>)}
                </div>
                <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
                  <button type="button" onClick={() => void reviewEv(ev.evidence_id, "REVIEWED_ACCEPTED")} className="admin-primary-btn" style={{ padding: "4px 10px", fontSize: 11 }}>Accept Evidence</button>
                  <button type="button" onClick={() => void reviewEv(ev.evidence_id, "ADDITIONAL_EVIDENCE_REQUESTED")} style={{ padding: "4px 10px", fontSize: 11, borderRadius: 6, border: "1px solid #f59e0b", background: "#fffbeb", cursor: "pointer" }}>Request More</button>
                  <button type="button" onClick={() => void reviewEv(ev.evidence_id, "REVIEWED_REJECTED")} style={{ padding: "4px 10px", fontSize: 11, borderRadius: 6, border: "1px solid #ef4444", background: "#fef2f2", cursor: "pointer" }}>Reject</button>
                </div>
              </div>
            ))}
            {!evidenceList.length && <p className="admin-empty">No field evidence uploaded yet.</p>}
          </div>
        </section>
      )}

      {/* EXT-05 */}
      {tab === "silent" && (
        <section className="admin-panel" style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Bell size={20} />
            <h3>Silent Citizens & Pending Follow-ups</h3>
          </div>
          <p style={{ fontSize: 12, color: "#64748b" }}>Citizen silence NEVER counts as agreement that a problem is fixed. Urgent unanswered cases are flagged for human attention.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input type="datetime-local" value={silentClock} onChange={(e) => setSilentClock(e.target.value)} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <button type="button" disabled={busy} onClick={() => void runSilentScan()} className="admin-primary-btn">Run Reminder Scan</button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Grievance ID</th><th>Priority</th><th>Status</th><th>Reminders</th><th>Urgent Flag</th><th>Last Prompt</th></tr></thead>
              <tbody>
                {silentCases.map((c) => (
                  <tr key={c.grievance_id}>
                    <td><strong>{c.grievance_id}</strong></td>
                    <td>{c.priority}</td>
                    <td>{c.status}</td>
                    <td>{c.reminder_count || 0}</td>
                    <td>{c.urgent_unanswered_flag ? "URGENT HUMAN ATTENTION" : "No"}</td>
                    <td>{formatDate(c.last_clarification_prompt_at || c.createdAt)}</td>
                  </tr>
                ))}
                {!silentCases.length && <tr><td colSpan="6" className="admin-empty">No unanswered citizen follow-ups right now.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* EXT-06 */}
      {tab === "hotspots" && (
        <section className="admin-panel" style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <MapPin size={20} />
              <h3>Recurring Hotspots & Possible Root Causes</h3>
            </div>
            <button type="button" disabled={busy} onClick={() => void runHotspotAnalysis()} className="admin-primary-btn">Analyze Hotspots</button>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {hotspots.map((h) => (
              <div key={h.hotspot_id} style={{ padding: 14, borderRadius: 10, border: "1px solid #e2e8f0", background: "#fff", fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <strong>{h.locality}, {h.taluka} — {h.category_id}</strong>
                  <span><strong>{h.pattern}</strong> ({h.span_days} days span)</span>
                </div>
                <p style={{ marginTop: 6 }}>{h.possible_root_cause}</p>
                <p style={{ marginTop: 4, fontSize: 12, color: "#64748b" }}>Uncertainty: {h.uncertainty_note}</p>
                <p style={{ marginTop: 4, fontSize: 12 }}>Cited Cases: {(h.cited_cases || []).map((c) => c.grievance_id).join(", ")}</p>
                {h.preventive_recommendation && (
                  <p style={{ marginTop: 6, padding: 8, borderRadius: 6, background: "#f0fdfa", fontSize: 12 }}>
                    <strong>Mock Recommendation:</strong> {h.preventive_recommendation}
                  </p>
                )}
                <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 12 }}>Status: <strong>{h.review_status}</strong></span>
                  <button type="button" onClick={() => void reviewHotspotItem(h.hotspot_id, "APPROVED_INSPECTION")} className="admin-primary-btn" style={{ padding: "4px 10px", fontSize: 11 }}>Approve Inspection (Mock)</button>
                  <button type="button" onClick={() => void reviewHotspotItem(h.hotspot_id, "DISMISSED")} style={{ padding: "4px 10px", fontSize: 11, borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>Dismiss</button>
                </div>
              </div>
            ))}
            {!hotspots.length && <p className="admin-empty">Click "Analyze Hotspots" to distinguish duplicates vs recurring incidents.</p>}
          </div>
        </section>
      )}

      {/* EXT-07 */}
      {tab === "escalations" && (
        <section className="admin-panel" style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Clock3 size={20} />
            <h3>Escalations & Simulated SLA Clock</h3>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input type="datetime-local" value={simClock} onChange={(e) => setSimClock(e.target.value)} style={{ padding: 8, borderRadius: 6, border: "1px solid #cbd5e1" }} />
            <button type="button" disabled={busy} onClick={() => void runEscCheck()} className="admin-primary-btn">Run Escalation Check (Simulated Clock)</button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Grievance ID</th><th>Status</th><th>Level</th><th>Reopened</th><th>Next Deadline</th><th>Intervention</th></tr></thead>
              <tbody>
                {escalations.map((g) => (
                  <tr key={g.grievance_id}>
                    <td><strong>{g.grievance_id}</strong></td>
                    <td>{g.status}</td>
                    <td><strong>{g.escalation_level}</strong></td>
                    <td>{g.reopened_count || 0}</td>
                    <td>{formatDate(g.escalation_deadline || g.sla_deadline)}</td>
                    <td>{g.human_intervention_required ? <span style={{ color: "#b91c1c", fontWeight: 700 }}><AlertTriangle size={13} /> REQUIRED</span> : "No"}</td>
                  </tr>
                ))}
                {!escalations.length && <tr><td colSpan="6" className="admin-empty">No escalated or disputed grievances yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
