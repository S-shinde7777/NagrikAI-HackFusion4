import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock3,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import api from "../services/api";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const formatTimestamp = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

export default function TraceViewer() {
  const { traceId: routeTraceId } = useParams();
  const navigate = useNavigate();

  const [inputId, setInputId] = useState(routeTraceId || "");
  const [traceData, setTraceData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchTrace = useCallback(async (id) => {
    const cleanId = String(id || "").trim();
    if (!cleanId) {
      setError("Please enter a valid trace UUID.");
      return;
    }
    if (!UUID_REGEX.test(cleanId)) {
      setError("Trace ID must be a valid UUID format.");
      setTraceData(null);
      return;
    }

    setLoading(true);
    setError("");
    setTraceData(null);

    try {
      const response = await api.get(`/trace/${encodeURIComponent(cleanId)}`);
      if (!response.data?.success) {
        throw new Error(response.data?.message || "Trace not found.");
      }
      setTraceData(response.data);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load trace information."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!routeTraceId) return undefined;
    const timer = window.setTimeout(() => {
      setInputId(routeTraceId);
      void fetchTrace(routeTraceId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [routeTraceId, fetchTrace]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = inputId.trim();
    if (!clean) {
      setError("Please enter a trace ID.");
      return;
    }
    navigate(`/trace/${encodeURIComponent(clean)}`);
  };

  return (
    <main
      style={{
        minHeight: "calc(100vh - 86px)",
        background: "linear-gradient(180deg, #f4faf9 0%, #f8fbff 100%)",
        padding: "40px 6%",
      }}
    >
      <div style={{ maxWidth: 880, margin: "0 auto" }}>
        <button
          type="button"
          onClick={() => navigate("/")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "transparent",
            border: "none",
            color: "#087f75",
            fontWeight: 700,
            fontSize: 13,
            cursor: "pointer",
            marginBottom: 18,
          }}
        >
          <ArrowLeft size={16} /> Back to Home
        </button>

        <section
          style={{
            background: "#fff",
            border: "1px solid #e2eceb",
            borderRadius: 16,
            padding: "28px 24px",
            boxShadow: "0 10px 30px rgba(16, 44, 71, 0.05)",
            marginBottom: 24,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginBottom: 8,
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: "#e6f8f5",
                color: "#079b8c",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Activity size={22} />
            </div>
            <div>
              <h1
                style={{
                  margin: 0,
                  fontSize: "clamp(1.3rem, 2.5vw, 1.75rem)",
                  color: "#102c47",
                  fontFamily: "'Manrope', sans-serif",
                }}
              >
                Public AI Trace Viewer
              </h1>
              <p style={{ margin: "2px 0 0", color: "#526579", fontSize: 14 }}>
                Inspect transparent, read-only AI agent execution timelines for any grievance trace ID.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              marginTop: 20,
            }}
          >
            <input
              type="text"
              value={inputId}
              onChange={(e) => setInputId(e.target.value)}
              placeholder="Enter trace UUID (e.g. 550e8400-e29b-41d4-a716-446655440000)"
              aria-label="Trace ID"
              style={{
                flex: "1 1 280px",
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                fontSize: 14,
                color: "#102c47",
                outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={loading}
              className="primary-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: "12px 20px",
                borderRadius: 10,
                background: "#087f75",
                color: "#fff",
                border: "none",
                fontWeight: 700,
                fontSize: 14,
                cursor: loading ? "not-allowed" : "pointer",
                opacity: loading ? 0.7 : 1,
              }}
            >
              <Search size={16} />
              {loading ? "Loading..." : "Inspect Trace"}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              style={{
                marginTop: 16,
                padding: "12px 14px",
                borderRadius: 10,
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13.5,
              }}
            >
              <AlertCircle size={17} />
              <span>{error}</span>
            </div>
          )}
        </section>

        {traceData && (
          <section
            style={{
              background: "#fff",
              border: "1px solid #e2eceb",
              borderRadius: 16,
              padding: "24px",
              boxShadow: "0 10px 30px rgba(16, 44, 71, 0.05)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                paddingBottom: 16,
                borderBottom: "1px solid #edf2f7",
                marginBottom: 20,
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#078c80", letterSpacing: 1 }}>
                  VERIFIED EXECUTION TRACE
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "#334155",
                    fontFamily: "monospace",
                    wordBreak: "break-all",
                    marginTop: 2,
                  }}
                >
                  {traceData.trace_id}
                </div>
              </div>
              <span
                style={{
                  background: "#e6f8f5",
                  color: "#087f75",
                  fontWeight: 700,
                  fontSize: 12,
                  padding: "6px 12px",
                  borderRadius: 999,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <ShieldCheck size={14} /> {traceData.total_events} Event(s)
              </span>
            </div>

            <div style={{ display: "grid", gap: 14 }}>
              {(traceData.timeline || []).map((event, idx) => {
                const isSuccess = event.status === "SUCCESS";
                return (
                  <div
                    key={`${event.timestamp}-${idx}`}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "auto 1fr auto",
                      alignItems: "start",
                      gap: 14,
                      padding: "14px 16px",
                      borderRadius: 12,
                      background: isSuccess ? "#f8fcfb" : "#fef7f7",
                      border: `1px solid ${isSuccess ? "#d9f2ec" : "#fecaca"}`,
                    }}
                  >
                    <div
                      style={{
                        color: isSuccess ? "#087f75" : "#dc2626",
                        marginTop: 2,
                      }}
                    >
                      {isSuccess ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, color: "#102c47", fontSize: 14 }}>
                        {event.stage}
                      </div>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          marginTop: 4,
                          fontSize: 12,
                          color: "#526579",
                        }}
                      >
                        <Bot size={13} /> {event.agent}
                      </div>
                    </div>
                    <div
                      style={{
                        textAlign: "right",
                        fontSize: 11.5,
                        color: "#64748b",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 8px",
                          borderRadius: 999,
                          fontWeight: 700,
                          fontSize: 11,
                          background: isSuccess ? "#dcfce7" : "#fee2e2",
                          color: isSuccess ? "#166534" : "#991b1b",
                          marginBottom: 4,
                        }}
                      >
                        {event.status}
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
                        <Clock3 size={12} /> {formatTimestamp(event.timestamp)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
