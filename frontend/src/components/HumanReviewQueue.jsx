import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";
import api from "../services/api";

export default function HumanReviewQueue({ departments = [], categories = [], officers = [] }) {
  const [reviews, setReviews] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sensitiveOnly, setSensitiveOnly] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selected, setSelected] = useState(null);
  const [decisionCategory, setDecisionCategory] = useState("");
  const [decisionDept, setDecisionDept] = useState("");
  const [decisionOfficer, setDecisionOfficer] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
      });
      if (search.trim()) params.set("search", search.trim());
      if (sensitiveOnly) params.set("sensitive", "true");
      if (departmentFilter) params.set("department_id", departmentFilter);

      const res = await api.get(`/admin/human-reviews?${params.toString()}`);
      if (!res.data?.success) {
        throw new Error(res.data?.message || "Unable to load human review queue.");
      }
      setReviews(res.data.reviews || []);
      setPagination(res.data.pagination || { page: 1, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to load queue.");
    } finally {
      setLoading(false);
    }
  }, [page, search, sensitiveOnly, departmentFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadQueue();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadQueue]);

  const openModal = (item) => {
    setSelected(item);
    setDecisionCategory(item.category_id || "");
    setDecisionDept(item.assigned_department_id || item.department_id || "");
    setDecisionOfficer("");
    setDecisionNote("");
    setError("");
  };

  const eligibleOfficers = officers.filter(
    (o) =>
      o.isActive !== false &&
      o.is_active !== false &&
      o.status !== "Inactive" &&
      (!decisionDept || o.departmentId === decisionDept || o.department_id === decisionDept)
  );

  const submitDecision = async (decision) => {
    if (!selected) return;
    if (decision === "REJECT" && decisionNote.trim().length < 5) {
      setError("Please provide a rejection reason (at least 5 characters).");
      return;
    }

    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const res = await api.patch(`/admin/human-reviews/${encodeURIComponent(selected.grievance_id)}`, {
        decision,
        category_id: decisionCategory || null,
        department_id: decisionDept || null,
        officer_id: decisionOfficer || null,
        reason: decisionNote.trim(),
      });
      if (!res.data?.success) {
        throw new Error(res.data?.message || "Action failed.");
      }
      setNotice(res.data.message || "Decision recorded.");
      setSelected(null);
      await loadQueue();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to submit decision.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Human Review Queue</h2>
          <p className="text-sm text-slate-500">
            Review grievances marked UNDER_REVIEW, verify policy/safety flags, and route or reject with full audit logging.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search ID, complaint text, category..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => {
            setPage(1);
            setDepartmentFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.department_id} value={d.department_id}>
              {d.department_id} — {d.department_name || d.name}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={sensitiveOnly}
            onChange={(e) => {
              setPage(1);
              setSensitiveOnly(e.target.checked);
            }}
          />
          Sensitive only
        </label>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading human review queue...</div>
        ) : reviews.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No grievances currently require human review.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Grievance ID</th>
                <th className="px-4 py-3">Category / Dept</th>
                <th className="px-4 py-3">Confidence</th>
                <th className="px-4 py-3">Flags & Reason</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reviews.map((item) => (
                <tr key={item.grievance_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                    {item.grievance_id}
                    <div className="text-xs font-sans font-normal text-slate-500">{item.priority || "MEDIUM"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{item.category_id || "Unverified"}</div>
                    <div className="text-xs text-slate-500">{item.assigned_department_id || item.department_id || "Unassigned"}</div>
                  </td>
                  <td className="px-4 py-3">
                    {typeof item.category_confidence === "number"
                      ? `${Math.round(item.category_confidence * 100)}%`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {item.sensitive && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                          <ShieldAlert size={12} /> Sensitive
                        </span>
                      )}
                      {item.identity_hiding && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                          Identity Protected
                        </span>
                      )}
                      {!item.citizen_confirmed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          <AlertTriangle size={12} /> Unconfirmed
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">{item.human_review_reason || "Manual review requested"}</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openModal(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      <Eye size={14} /> Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Review {selected.grievance_id}</h3>
                <p className="text-xs text-slate-500">
                  Mock WorkOrder creation only — no real government department is contacted.
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-700">
                <X size={20} />
              </button>
            </div>

            <div className="mb-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
              <strong className="mb-1 block text-xs uppercase text-slate-500">Complaint Text</strong>
              {selected.complaint_text}
              {selected.ai_summary && (
                <div className="mt-3 border-t border-slate-200 pt-2">
                  <strong className="text-xs uppercase text-slate-500">AI Summary:</strong> {selected.ai_summary}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-600">
                Category
                <select
                  value={decisionCategory}
                  onChange={(e) => setDecisionCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.category_id} — {c.category} / {c.subcategory}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-600">
                Department
                <select
                  value={decisionDept}
                  onChange={(e) => {
                    setDecisionDept(e.target.value);
                    setDecisionOfficer("");
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Use category default</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.department_id} — {d.department_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-3 block text-xs font-semibold text-slate-600">
              Assign Active Officer (Optional)
              <select
                value={decisionOfficer}
                onChange={(e) => setDecisionOfficer(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Leave unassigned in department queue</option>
                {eligibleOfficers.map((o) => (
                  <option key={o.id || o._id} value={o.id || o._id}>
                    {o.name} ({o.departmentId || o.department_id})
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-3 block text-xs font-semibold text-slate-600">
              Review Note / Mandatory Rejection Reason
              <textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Explain routing decision or mandatory reason for rejection..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </label>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitDecision("REJECT")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <XCircle size={16} /> Reject Grievance
              </button>
              <button
                type="button"
                disabled={submitting || !selected.citizen_confirmed}
                onClick={() => void submitDecision("APPROVE_ROUTING")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <CheckCircle2 size={16} /> Approve Routing & Create Mock WorkOrder
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
