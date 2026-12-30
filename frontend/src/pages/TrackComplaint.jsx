import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  FileSearch,
  LoaderCircle,
  Search,
  ShieldCheck,
} from "lucide-react";
import api from "../services/api";

const formatStatus = (value) =>
  String(value || "UNKNOWN").replaceAll("_", " ");

const formatDate = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString();
};

export default function TrackComplaint() {
  const [reference, setReference] = useState("");
  const [traceId, setTraceId] = useState("");
  const [tracking, setTracking] = useState(null);
  const [trace, setTrace] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeMsg, setDisputeMsg] = useState("");
  const [disputing, setDisputing] = useState(false);

  const track = async (event) => {
    event.preventDefault();
    const id = reference.trim();
    if (!id) {
      setError("Enter your grievance reference number.");
      return;
    }

    setLoading(true);
    setError("");
    setTracking(null);
    setTrace(null);

    try {
      const response = await api.get(
        `/grievances/${encodeURIComponent(id)}/track`
      );
      setTracking(response.data);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to find this grievance. Check the reference number."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadTrace = async () => {
    const id = traceId.trim();
    if (!id) {
      setError("Enter a trace ID.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await api.get(
        `/trace/${encodeURIComponent(id)}`
      );
      setTrace(response.data);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load this trace."
      );
    } finally {
      setLoading(false);
    }
  };

  const submitDispute = async () => {
    const gid = tracking?.tracking?.grievance_id;
    if (!gid || disputeReason.trim().length < 5) {
      setError("Please enter a dispute reason (at least 5 characters).");
      return;
    }
    setDisputing(true);
    setError("");
    setDisputeMsg("");
    try {
      const res = await api.post(`/extensions/grievances/${encodeURIComponent(gid)}/dispute`, {
        reason: disputeReason.trim(),
      });
      setDisputeMsg(res.data?.message || "Grievance reopened and escalated.");
      setDisputeReason("");
      const refreshed = await api.get(`/grievances/${encodeURIComponent(gid)}/track`);
      setTracking(refreshed.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to submit dispute.");
    } finally {
      setDisputing(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-86px)] bg-slate-50 px-4 py-10 md:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-teal-700"
        >
          <ArrowLeft size={17} /> Back to Home
        </Link>

        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-teal-100 text-teal-700">
            <FileSearch size={28} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Track Your Grievance
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Use your public grievance reference to follow progress.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
          <form onSubmit={track} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Example: NAG-XXXXXX-XXXX"
                className="h-12 w-full rounded-xl border border-slate-200 pl-11 pr-4 text-sm outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? <LoaderCircle size={18} className="animate-spin" /> : <Search size={18} />}
              Track
            </button>
          </form>
          {error && (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </section>

        {tracking?.tracking && (
          <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Grievance Status</p>
                  <h2 className="mt-2 text-xl font-bold text-slate-900">{tracking.tracking.grievance_id}</h2>
                </div>
                <span className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-700">
                  {formatStatus(tracking.tracking.status)}
                </span>
              </div>
              <div className="space-y-4 text-sm">
                <Detail label="Category" value={tracking.tracking.category || "Not available"} />
                <Detail label="Subcategory" value={tracking.tracking.subcategory || "Not available"} />
                <Detail label="Priority" value={tracking.tracking.priority || "Not available"} />
                <Detail label="Resolution" value={formatStatus(tracking.tracking.resolution_status)} />
                <Detail label="SLA deadline" value={formatDate(tracking.tracking.sla?.deadline)} />
              </div>
              {["RESOLVED", "IN_PROGRESS", "REOPENED"].includes(tracking.tracking.status) && (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <h3 className="mb-2 text-sm font-bold text-slate-800">Dispute Resolution / Reopen Same Case</h3>
                  <p className="mb-3 text-xs text-slate-500">
                    Not satisfied? Reopen this exact grievance ID and escalate one level without creating a duplicate complaint.
                  </p>
                  <textarea
                    rows={2}
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Explain why this resolution is disputed (min 5 chars)..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    disabled={disputing}
                    onClick={submitDispute}
                    className="mt-2 inline-flex items-center justify-center rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    {disputing ? "Reopening..." : "Dispute & Escalate Case"}
                  </button>
                  {disputeMsg && (
                    <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                      {disputeMsg}
                    </div>
                  )}
                </div>
              )}
              {tracking.work_orders?.length > 0 && (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <h3 className="mb-3 text-sm font-bold text-slate-800">Department Work Orders</h3>
                  {tracking.work_orders.map((workOrder) => (
                    <div key={workOrder.work_order_id} className="mb-2 rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <strong className="text-xs text-slate-800">{workOrder.department}</strong>
                        <span className="text-xs font-bold text-teal-700">{formatStatus(workOrder.status)}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {workOrder.work_order_id}{workOrder.is_mock ? " · Mock work order" : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-5 text-sm font-bold text-slate-800">Public Timeline</h3>
              {tracking.timeline?.length ? (
                tracking.timeline.map((item, index) => (
                  <div key={`${item.event}-${index}`} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="grid h-8 w-8 place-items-center rounded-full bg-teal-100 text-teal-700">
                        {index === tracking.timeline.length - 1 ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}
                      </div>
                      {index < tracking.timeline.length - 1 && <div className="h-full w-px bg-slate-200" />}
                    </div>
                    <div className="pb-6">
                      <p className="text-sm font-bold text-slate-800">{item.title}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(item.timestamp)}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No public timeline events are available yet.</p>
              )}
            </div>
          </section>
        )}

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-4 flex items-center gap-3">
            <ShieldCheck size={20} className="text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-800">Processing Trace</h2>
              <p className="text-xs text-slate-500">View privacy-safe AI and policy activity.</p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              value={traceId}
              onChange={(event) => setTraceId(event.target.value)}
              placeholder="Trace UUID"
              className="h-11 flex-1 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
            />
            <button
              type="button"
              onClick={loadTrace}
              disabled={loading}
              className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 hover:border-teal-500 hover:text-teal-700"
            >
              View Trace
            </button>
          </div>
          {trace?.timeline && (
            <div className="mt-5 space-y-2">
              {trace.timeline.map((item, index) => (
                <div key={`${item.stage}-${index}`} className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{item.stage}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.agent} · {formatStatus(item.status)}</p>
                  </div>
                  <Clock3 size={16} className="shrink-0 text-teal-600" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Detail({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
      <span className="text-slate-500">{label}</span>
      <strong className="text-right text-slate-800">{value}</strong>
    </div>
  );
}
