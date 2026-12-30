import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileCheck2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";

import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import ExtensionsHub from "../components/ExtensionsHub";
import "./OfficerDashboard.css";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "work-orders", label: "Work Orders", icon: ClipboardList },
  { id: "reviews", label: "Resolution Reviews", icon: FileCheck2 },
  { id: "extensions", label: "Tasks & Evidence", icon: Activity },
  { id: "sla", label: "SLA Alerts", icon: Bell },
  { id: "policies", label: "Safety Policies", icon: ShieldCheck },
];

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Something went wrong. Please try again.";

const getId = (value) => {
  if (!value) return "";
  if (typeof value === "object") {
    return String(value._id || value.id || "");
  }
  return String(value);
};

const formatDate = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleString();
};

const formatStatus = (value) =>
  String(value || "UNKNOWN").replaceAll("_", " ");

const statusClass = (value) =>
  String(value || "").toLowerCase().replaceAll("_", "-");

const priorityClass = (value) =>
  String(value || "low").toLowerCase();

export default function OfficerDashboard() {
  const { user, logout } = useAuth();

  const [activeTab, setActiveTab] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [workOrders, setWorkOrders] = useState([]);
  const [pendingReviews, setPendingReviews] = useState([]);
  const [resolutionHistory, setResolutionHistory] = useState([]);
  const [slaData, setSlaData] = useState(null);
  const [slaHistory, setSlaHistory] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [busyAction, setBusyAction] = useState("");

  const [selectedWorkOrder, setSelectedWorkOrder] = useState(null);
  const [selectedReview, setSelectedReview] = useState(null);
  const [resolutionText, setResolutionText] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [slaNote, setSlaNote] = useState("");
  const [slaTarget, setSlaTarget] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [workOrderFilter, setWorkOrderFilter] = useState("ALL");

  const loadDashboard = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    const results = await Promise.allSettled([
      api.get("/officer/work-orders"),
      api.get("/resolution-review/pending"),
      api.get("/resolution-review/history"),
      api.get("/sla/alerts"),
      api.get("/sla/alerts/history"),
    ]);

    const [workResult, reviewResult, resHistoryResult, slaResult, historyResult] = results;
    const failures = [];

    if (workResult.status === "fulfilled") {
      setWorkOrders(workResult.value.data?.work_orders || []);
    } else {
      failures.push(`Work Orders: ${getErrorMessage(workResult.reason)}`);
    }

    if (reviewResult.status === "fulfilled") {
      setPendingReviews(
        reviewResult.value.data?.pending_resolutions || []
      );
    } else {
      failures.push(`Resolution Reviews: ${getErrorMessage(reviewResult.reason)}`);
    }

    if (resHistoryResult.status === "fulfilled") {
      setResolutionHistory(resHistoryResult.value.data?.history || []);
    }

    if (slaResult.status === "fulfilled") {
      setSlaData(slaResult.value.data?.data || null);
    } else {
      failures.push(`SLA Alerts: ${getErrorMessage(slaResult.reason)}`);
    }

    if (historyResult.status === "fulfilled") {
      setSlaHistory(
        historyResult.value.data?.data?.alerts || []
      );
    } else {
      failures.push(`SLA History: ${getErrorMessage(historyResult.reason)}`);
    }

    if (failures.length) {
      setError(failures.join(" | "));
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDashboard();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  const notifySuccess = (message) => {
    setSuccessMessage(message);
    setActionError("");
    window.setTimeout(() => setSuccessMessage(""), 3500);
  };

  const runAction = async (key, action, successText) => {
    setBusyAction(key);
    setActionError("");
    setSuccessMessage("");

    try {
      await action();
      notifySuccess(successText);
      await loadDashboard(true);
      return true;
    } catch (err) {
      setActionError(getErrorMessage(err));
      return false;
    } finally {
      setBusyAction("");
    }
  };

  const currentUserId = getId(user?.id || user?._id);

  const isAssignedToCurrentUser = (workOrder) =>
    getId(workOrder?.assigned_officer) === currentUserId;

  const isOwnReview = (review) =>
    getId(review?.resolution_submitted_by) === currentUserId;

  const ownWorkOrders = workOrders.filter(isAssignedToCurrentUser);

  const filteredWorkOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return workOrders.filter((item) => {
      const matchesStatus =
        workOrderFilter === "ALL" ||
        item.status === workOrderFilter;

      const matchesSearch =
        !query ||
        [
          item.work_order_id,
          item.grievance?.grievance_id,
          item.grievance?.subcategory,
          item.department_name,
          item.task_description,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(query)
          );

      return matchesStatus && matchesSearch;
    });
  }, [workOrders, searchTerm, workOrderFilter]);

  const slaAlerts = slaData?.alerts || [];
  const slaSummary = slaData?.summary || {};

  const activePersistentAlerts = slaHistory.filter(
    (item) => item.status === "ACTIVE"
  );

  const stats = [
    {
      label: "Department Work Orders",
      value: workOrders.length,
      note: "Current page records",
      icon: ClipboardList,
      color: "blue",
    },
    {
      label: "Assigned to Me",
      value: ownWorkOrders.length,
      note: "Your assigned work orders",
      icon: Activity,
      color: "green",
    },
    {
      label: "Pending Reviews",
      value: pendingReviews.length,
      note: "Awaiting human review",
      icon: FileCheck2,
      color: "orange",
    },
    {
      label: "Overdue Grievances",
      value: slaSummary.overdue || 0,
      note: "Current department SLA",
      icon: AlertTriangle,
      color: "red",
    },
  ];

  const handleWorkOrderAction = async (workOrder, action) => {
    const id = workOrder.work_order_id;

    const endpoints = {
      accept: `/officer/work-orders/${id}/accept`,
      start: `/officer/work-orders/${id}/start`,
    };

    const successMessages = {
      accept: "Work order accepted successfully.",
      start: "Work order moved to In Progress.",
    };

    const success = await runAction(
      `${action}-${id}`,
      () => api.patch(endpoints[action]),
      successMessages[action]
    );

    if (success) setSelectedWorkOrder(null);
  };

  const submitResolution = async () => {
    if (!selectedWorkOrder) return;

    const value = resolutionText.trim();

    if (value.length < 10 || value.length > 2000) {
      setActionError("Resolution must contain 10 to 2000 characters.");
      return;
    }

    const id = selectedWorkOrder.work_order_id;

    const success = await runAction(
      `resolution-${id}`,
      () =>
        api.patch(
          `/officer/work-orders/${id}/submit-resolution`,
          { resolution_text: value }
        ),
      "Resolution submitted for human review."
    );

    if (success) {
      setSelectedWorkOrder(null);
      setResolutionText("");
    }
  };

  const reviewResolution = async (review, decision) => {
    const note = reviewNote.trim();

    if (decision === "reject" && (note.length < 10 || note.length > 1000)) {
      setActionError("Rejection note must contain 10 to 1000 characters.");
      return;
    }

    if (note.length > 1000) {
      setActionError("Review note cannot exceed 1000 characters.");
      return;
    }

    const id = review.grievance_id;
    const endpoint = `/resolution-review/${id}/${decision}`;

    const success = await runAction(
      `${decision}-${id}`,
      () =>
        api.patch(
          endpoint,
          note ? { review_note: note } : {}
        ),
      decision === "approve"
        ? "Resolution approved. Grievance marked resolved."
        : "Resolution rejected and returned for correction."
    );

    if (success) {
      setSelectedReview(null);
      setReviewNote("");
    }
  };

  const updateSLAStatus = async (alert, action) => {
    const note = slaNote.trim();

    if (action === "resolve" && (note.length < 1 || note.length > 1000)) {
      setActionError("Resolution note is required (maximum 1000 characters).");
      return;
    }

    const endpoint = `/sla/alerts/${alert._id}/${action}`;

    const success = await runAction(
      `${action}-${alert._id}`,
      () =>
        action === "resolve"
          ? api.patch(endpoint, { resolution_note: note })
          : api.patch(endpoint),
      action === "resolve"
        ? "SLA alert resolved."
        : "SLA alert acknowledged."
    );

    if (success) {
      setSlaTarget(null);
      setSlaNote("");
    }
  };

  const pageTitle = {
    overview: "Officer Overview",
    "work-orders": "Department Work Orders",
    reviews: "Resolution Reviews",
    extensions: "Linked Tasks, Evidence & Escalations",
    sla: "SLA Alerts",
    policies: "Safety & Policy Controls",
  }[activeTab];

  const closeSidebar = () => setSidebarOpen(false);

  const openWorkOrder = (item) => {
    setSelectedWorkOrder(item);
    setResolutionText("");
    setActionError("");
  };

  return (
    <div className="officer-app">
      <aside className={`off-sidebar ${sidebarOpen ? "mobile-open" : ""}`}>
        <div className="off-brand">
          <div className="off-brand-icon">
            <ShieldCheck size={23} />
          </div>
          <div>
            <strong>NagrikAI</strong>
            <small>OFFICER WORKSPACE</small>
          </div>
          <button
            className="off-close-menu"
            onClick={closeSidebar}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="off-nav-label">DEPARTMENT WORKSPACE</div>

        <nav className="off-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const count =
              item.id === "reviews"
                ? pendingReviews.length
                : item.id === "sla"
                  ? activePersistentAlerts.length
                  : null;

            return (
              <button
                key={item.id}
                className={activeTab === item.id ? "active" : ""}
                onClick={() => {
                  setActiveTab(item.id);
                  closeSidebar();
                }}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {count > 0 && (
                  <span className="off-nav-count">{count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="off-sidebar-bottom">
          <div className="off-profile-summary">
            <div className="off-profile-avatar">
              {(user?.name || "O").charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{user?.name || "Officer"}</strong>
              <small>{user?.email || "Officer account"}</small>
            </div>
          </div>

          <div className="off-sidebar-note">
            <ShieldCheck size={14} />
            <span>Authenticated officer session</span>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="off-mobile-overlay"
          onClick={closeSidebar}
          role="presentation"
        />
      )}

      <main className="off-main">
        <header className="off-topbar">
          <div className="off-breadcrumb">
            <button
              className="off-menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>
            <span>Officer Workspace</span>
            <ArrowRight size={13} />
            <strong>{pageTitle}</strong>
          </div>

          <div className="off-topbar-right">
            <button
              className="off-icon-button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              title="Refresh dashboard"
            >
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            </button>
            <div className="off-live-label">
              <span />
              BACKEND CONNECTED
            </div>
            <div className="off-top-avatar">
              {(user?.name || "O").charAt(0).toUpperCase()}
            </div>
            <button
              className="off-icon-button"
              onClick={logout}
              title="Logout"
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        <div className="off-content">
          {error && (
            <div className="off-policy-banner">
              <AlertTriangle size={20} />
              <div>
                <strong>Some dashboard data could not be loaded</strong>
                <p>{error}</p>
                <button className="off-text-button" onClick={() => loadDashboard()}>
                  Retry loading
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div className="off-policy-banner">
              <AlertTriangle size={19} />
              <div>
                <strong>Action could not be completed</strong>
                <p>{actionError}</p>
                <button
                  className="off-text-button"
                  onClick={() => setActionError("")}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {successMessage && (
            <div className="off-alert-item blue-alert">
              <CheckCircle2 size={18} />
              <div>
                <strong>{successMessage}</strong>
              </div>
            </div>
          )}

          {loading ? (
            <div className="off-empty-state">
              <RefreshCw size={28} />
              <h3>Loading officer workspace</h3>
              <p>Retrieving department work orders, reviews and SLA information.</p>
            </div>
          ) : (
            <>
              {activeTab === "overview" && (
                <>
                  <div className="off-page-heading">
                    <div>
                      <h1>Officer Overview</h1>
                      <p>
                        Department operations and assigned work at a glance.
                      </p>
                    </div>
                    <button
                      className="off-text-button"
                      onClick={() => loadDashboard(true)}
                    >
                      <RefreshCw size={14} /> Refresh data
                    </button>
                  </div>

                  <div className="off-stats-grid">
                    {stats.map((stat) => {
                      const Icon = stat.icon;
                      return (
                        <div className="off-stat-card" key={stat.label}>
                          <div className={`off-stat-icon ${stat.color}`}>
                            <Icon size={20} />
                          </div>
                          <div>
                            <p>{stat.label}</p>
                            <h2>{stat.value}</h2>
                            <span>{stat.note}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="off-overview-grid">
                    <section className="off-card">
                      <div className="off-card-heading">
                        <div>
                          <h3>Recent Department Work Orders</h3>
                          <p>Latest records returned by the backend</p>
                        </div>
                        <button
                          className="off-text-button"
                          onClick={() => setActiveTab("work-orders")}
                        >
                          View all <ArrowRight size={13} />
                        </button>
                      </div>

                      <div className="off-table-wrap">
                        <table className="off-table">
                          <thead>
                            <tr>
                              <th>WORK ORDER</th>
                              <th>GRIEVANCE</th>
                              <th>PRIORITY</th>
                              <th>STATUS</th>
                              <th />
                            </tr>
                          </thead>
                          <tbody>
                            {workOrders.slice(0, 6).map((item) => (
                              <tr key={item.work_order_id}>
                                <td className="off-id">{item.work_order_id}</td>
                                <td>{item.grievance?.grievance_id || "—"}</td>
                                <td>
                                  <span className={`off-pill ${priorityClass(item.priority)}`}>
                                    {item.priority || "—"}
                                  </span>
                                </td>
                                <td>
                                  <span className={`off-status ${statusClass(item.status)}`}>
                                    {formatStatus(item.status)}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    className="off-icon-button"
                                    onClick={() => openWorkOrder(item)}
                                    title="View work order"
                                  >
                                    <FileText size={14} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                            {!workOrders.length && (
                              <tr>
                                <td colSpan="5" className="off-empty">
                                  No department work orders found.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    <section className="off-card off-alert-card">
                      <div className="off-card-heading">
                        <div>
                          <h3>SLA Summary</h3>
                          <p>Current department monitoring</p>
                        </div>
                        <Clock3 size={19} />
                      </div>

                      {[
                        ["Overdue", slaSummary.overdue || 0, "red-alert"],
                        ["Due Today", slaSummary.due_today || 0, "yellow-alert"],
                        ["Due Soon", slaSummary.due_soon || 0, "yellow-alert"],
                        ["Within SLA", slaSummary.within_sla || 0, "blue-alert"],
                      ].map(([label, count, color]) => (
                        <div className={`off-alert-item ${color}`} key={label}>
                          <AlertTriangle size={16} />
                          <div>
                            <strong>{label}: {count}</strong>
                            <p>Grievances in this SLA category</p>
                          </div>
                        </div>
                      ))}

                      <button
                        className="off-text-button"
                        onClick={() => setActiveTab("sla")}
                      >
                        Open SLA alerts <ArrowRight size={13} />
                      </button>
                    </section>
                  </div>
                </>
              )}

              {activeTab === "work-orders" && (
                <>
                  <div className="off-page-heading">
                    <div>
                      <h1>Department Work Orders</h1>
                      <p>
                        Review and process work orders assigned to your department.
                        Actions are validated by the backend.
                      </p>
                    </div>
                  </div>

                  <div className="off-toolbar">
                    <div className="off-search">
                      <FileText size={16} />
                      <input
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder="Search work order, grievance or category..."
                      />
                    </div>
                    <div className="off-filter">
                      <select
                        value={workOrderFilter}
                        onChange={(event) => setWorkOrderFilter(event.target.value)}
                      >
                        <option value="ALL">All statuses</option>
                        <option value="CREATED">Created</option>
                        <option value="ACCEPTED">Accepted</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="COMPLETED">Completed</option>
                      </select>
                    </div>
                  </div>

                  <section className="off-card">
                    <div className="off-card-heading">
                      <div>
                        <h3>Work Order Queue</h3>
                        <p>{filteredWorkOrders.length} records in the current result</p>
                      </div>
                    </div>

                    <div className="off-table-wrap">
                      <table className="off-table">
                        <thead>
                          <tr>
                            <th>WORK ORDER</th>
                            <th>GRIEVANCE</th>
                            <th>CATEGORY</th>
                            <th>PRIORITY</th>
                            <th>WORK ORDER</th>
                            <th>GRIEVANCE STATUS</th>
                            <th>ASSIGNED TO ME</th>
                            <th>DUE DATE</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredWorkOrders.map((item) => {
                            const gStatus = item.grievance_status || item.grievance?.status || "UNKNOWN";
                            const rStatus = item.resolution_status || item.grievance?.resolution_status;
                            return (
                              <tr key={item.work_order_id}>
                                <td className="off-id">{item.work_order_id}</td>
                                <td>{item.grievance?.grievance_id || "—"}</td>
                                <td>{item.grievance?.subcategory || "—"}</td>
                                <td>
                                  <span className={`off-pill ${priorityClass(item.priority)}`}>
                                    {item.priority || "—"}
                                  </span>
                                </td>
                                <td>
                                  <span className={`off-status ${statusClass(item.status)}`}>
                                    {formatStatus(item.status)}
                                  </span>
                                </td>
                                <td>
                                  <span
                                    className={`off-status ${statusClass(gStatus)}`}
                                    style={
                                      gStatus === "RESOLVED"
                                        ? { background: "#dcfce7", color: "#166534" }
                                        : undefined
                                    }
                                  >
                                    {formatStatus(gStatus)}
                                  </span>
                                  {rStatus && rStatus !== "NOT_SUBMITTED" && (
                                    <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>
                                      Review: {formatStatus(rStatus)}
                                    </div>
                                  )}
                                </td>
                                <td>{isAssignedToCurrentUser(item) ? "Yes" : "No"}</td>
                                <td>{formatDate(item.due_date)}</td>
                                <td>
                                  <button
                                    className="off-icon-button"
                                    onClick={() => openWorkOrder(item)}
                                    title="View and process"
                                  >
                                    <ArrowRight size={14} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                          {!filteredWorkOrders.length && (
                            <tr>
                              <td colSpan="9" className="off-empty">
                                No matching work orders found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}

              {activeTab === "reviews" && (
                <>
                  <div className="off-page-heading">
                    <div>
                      <h1>Resolution Reviews</h1>
                      <p>
                        Review submitted resolution proposals. Officers cannot
                        approve or reject their own submissions.
                      </p>
                    </div>
                  </div>

                  <section className="off-card">
                    <div className="off-card-heading">
                      <div>
                        <h3>Pending Human Review</h3>
                        <p>{pendingReviews.length} pending resolution(s)</p>
                      </div>
                    </div>

                    <div className="off-table-wrap">
                      <table className="off-table">
                        <thead>
                          <tr>
                            <th>GRIEVANCE</th>
                            <th>CATEGORY</th>
                            <th>PRIORITY</th>
                            <th>SUBMITTED</th>
                            <th>REVIEW STATUS</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pendingReviews.map((review) => (
                            <tr key={review.grievance_id}>
                              <td className="off-id">{review.grievance_id}</td>
                              <td>{review.subcategory || review.category_id || "—"}</td>
                              <td>
                                <span className={`off-pill ${priorityClass(review.priority)}`}>
                                  {review.priority || "—"}
                                </span>
                              </td>
                              <td>{formatDate(review.resolution_submitted_at)}</td>
                              <td>
                                <span className="off-status pending">
                                  {formatStatus(review.resolution_status)}
                                </span>
                              </td>
                              <td>
                                <button
                                  className="off-icon-button"
                                  onClick={() => {
                                    setSelectedReview(review);
                                    setReviewNote("");
                                    setActionError("");
                                  }}
                                  title="Review resolution"
                                >
                                  <FileCheck2 size={14} />
                                </button>
                              </td>
                            </tr>
                          ))}
                          {!pendingReviews.length && (
                            <tr>
                              <td colSpan="6" className="off-empty">
                                No pending resolution reviews.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <section className="off-card" style={{ marginTop: 20 }}>
                    <div className="off-card-heading">
                      <div>
                        <h3>Resolved & Reviewed History</h3>
                        <p>{resolutionHistory.length} completed review(s)</p>
                      </div>
                    </div>

                    <div className="off-table-wrap">
                      <table className="off-table">
                        <thead>
                          <tr>
                            <th>GRIEVANCE</th>
                            <th>CATEGORY</th>
                            <th>GRIEVANCE STATUS</th>
                            <th>REVIEW DECISION</th>
                            <th>REVIEWED AT</th>
                            <th>NOTE</th>
                          </tr>
                        </thead>
                        <tbody>
                          {resolutionHistory.map((item) => (
                            <tr key={item.grievance_id}>
                              <td className="off-id">{item.grievance_id}</td>
                              <td>{item.subcategory || item.category_id || "—"}</td>
                              <td>
                                <span
                                  className={`off-status ${statusClass(item.status)}`}
                                  style={
                                    item.status === "RESOLVED"
                                      ? { background: "#dcfce7", color: "#166534" }
                                      : undefined
                                  }
                                >
                                  {formatStatus(item.status)}
                                </span>
                              </td>
                              <td>
                                <strong>{formatStatus(item.resolution_status)}</strong>
                              </td>
                              <td>{formatDate(item.resolution_reviewed_at || item.resolved_at)}</td>
                              <td>{item.resolution_review_note || "—"}</td>
                            </tr>
                          ))}
                          {!resolutionHistory.length && (
                            <tr>
                              <td colSpan="6" className="off-empty">
                                No reviewed resolution history yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}

              {activeTab === "extensions" && (
                <>
                  <div className="off-page-heading">
                    <div>
                      <h1>Linked Tasks, Field Evidence & Escalations</h1>
                      <p>
                        Coordinate dependent departmental tasks, upload field verification evidence, and track escalations.
                      </p>
                    </div>
                  </div>
                  <ExtensionsHub mode="officer" defaultTab="tasks" />
                </>
              )}

              {activeTab === "sla" && (
                <>
                  <div className="off-page-heading">
                    <div>
                      <h1>SLA Alerts</h1>
                      <p>
                        Current SLA monitoring and persistent alert lifecycle
                        for your department.
                      </p>
                    </div>
                  </div>

                  <div className="off-stats-grid">
                    {[
                      ["Overdue", slaSummary.overdue || 0, "red"],
                      ["Due Today", slaSummary.due_today || 0, "orange"],
                      ["Due Soon", slaSummary.due_soon || 0, "orange"],
                      ["Active Persistent Alerts", activePersistentAlerts.length, "blue"],
                    ].map(([label, value, color]) => (
                      <div className="off-stat-card" key={label}>
                        <div className={`off-stat-icon ${color}`}>
                          <AlertTriangle size={20} />
                        </div>
                        <div>
                          <p>{label}</p>
                          <h2>{value}</h2>
                          <span>Backend-reported count</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <section className="off-card" style={{ marginBottom: 20 }}>
                    <div className="off-card-heading">
                      <div>
                        <h3>Current SLA Monitoring</h3>
                        <p>Calculated from active department grievances</p>
                      </div>
                    </div>

                    <div className="off-table-wrap">
                      <table className="off-table">
                        <thead>
                          <tr>
                            <th>GRIEVANCE</th>
                            <th>CATEGORY ID</th>
                            <th>PRIORITY</th>
                            <th>STATUS</th>
                            <th>DEADLINE</th>
                            <th>REMAINING / OVERDUE</th>
                          </tr>
                        </thead>
                        <tbody>
                          {slaAlerts.map((alert, index) => (
                            <tr key={`${alert.grievance_id}-${index}`}>
                              <td className="off-id">{alert.grievance_id}</td>
                              <td>{alert.category_id || "—"}</td>
                              <td>{alert.priority || "—"}</td>
                              <td>
                                <span className={`off-sla ${statusClass(alert.status)}`}>
                                  {formatStatus(alert.status)}
                                </span>
                              </td>
                              <td>{formatDate(alert.sla_deadline)}</td>
                              <td>
                                {alert.status === "OVERDUE"
                                  ? `${alert.overdue_days} day(s) overdue`
                                  : alert.remaining_days == null
                                    ? "Not available"
                                    : `${alert.remaining_days} day(s) remaining`}
                              </td>
                            </tr>
                          ))}
                          {!slaAlerts.length && (
                            <tr>
                              <td colSpan="6" className="off-empty">
                                No current SLA records found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="off-card">
                    <div className="off-card-heading">
                      <div>
                        <h3>Persistent Alert History</h3>
                        <p>Acknowledge or resolve active persistent alerts</p>
                      </div>
                    </div>

                    <div className="off-table-wrap">
                      <table className="off-table">
                        <thead>
                          <tr>
                            <th>GRIEVANCE RECORD</th>
                            <th>ALERT TYPE</th>
                            <th>DEADLINE</th>
                            <th>STATUS</th>
                            <th>LAST DETECTED</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>
                        <tbody>
                          {slaHistory.map((alert) => (
                            <tr key={alert._id}>
                              <td className="off-id">
                                {getId(alert.grievance_id) || "—"}
                              </td>
                              <td>{formatStatus(alert.alert_type)}</td>
                              <td>{formatDate(alert.sla_deadline)}</td>
                              <td>
                                <span className={`off-status ${statusClass(alert.status)}`}>
                                  {formatStatus(alert.status)}
                                </span>
                              </td>
                              <td>{formatDate(alert.last_detected_at)}</td>
                              <td>
                                {alert.status === "ACTIVE" && (
                                  <button
                                    className="off-text-button"
                                    onClick={() => {
                                      setSlaTarget(alert);
                                      setSlaNote("");
                                      setActionError("");
                                    }}
                                  >
                                    Manage
                                  </button>
                                )}
                                {alert.status !== "ACTIVE" && "—"}
                              </td>
                            </tr>
                          ))}
                          {!slaHistory.length && (
                            <tr>
                              <td colSpan="6" className="off-empty">
                                No persistent SLA alert history found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}

              {activeTab === "policies" && (
                <>
                  <div className="off-page-heading">
                    <div>
                      <h1>Safety & Policy Controls</h1>
                      <p>
                        Operational safeguards enforced by the NagrikAI backend.
                      </p>
                    </div>
                  </div>

                  <div className="off-policy-banner">
                    <ShieldCheck size={22} />
                    <div>
                      <strong>Human oversight is mandatory for protected cases</strong>
                      <p>
                        Sensitive grievances and cases requiring human review
                        are restricted from normal automated work-order execution.
                        Backend authorization remains authoritative.
                      </p>
                    </div>
                  </div>

                  <section className="off-card">
                    <div className="off-card-heading">
                      <div>
                        <h3>Verified Backend Safeguards</h3>
                        <p>Controls enforced by the existing API workflow</p>
                      </div>
                    </div>

                    {[
                      {
                        title: "Department isolation",
                        description:
                          "Officers can access work orders and SLA records belonging to their assigned department.",
                      },
                      {
                        title: "Authenticated officer actions",
                        description:
                          "Accept, start and resolution submission endpoints require an authorized officer session.",
                      },
                      {
                        title: "Work-order ownership",
                        description:
                          "Only the assigned officer can start and submit a resolution for an accepted work order.",
                      },
                      {
                        title: "Human resolution review",
                        description:
                          "Submitting a resolution does not directly resolve the grievance. A review decision is required.",
                      },
                      {
                        title: "Independent resolution review",
                        description:
                          "An officer cannot approve or reject their own submitted resolution.",
                      },
                      {
                        title: "Protected grievance handling",
                        description:
                          "Sensitive and human-review cases are blocked from the normal autonomous work-order flow.",
                      },
                      {
                        title: "Audit logging",
                        description:
                          "Backend workflow actions record audit events for traceability.",
                      },
                      {
                        title: "Mock work-order boundary",
                        description:
                          "The current work-order workflow is simulated. It does not contact or dispatch real government departments.",
                      },
                    ].map((policy) => (
                      <div className="off-policy-row" key={policy.title}>
                        <div>
                          <strong>{policy.title}</strong>
                          <p>{policy.description}</p>
                        </div>
                        <div className="off-policy-flags">
                          <span className="flag-active">Backend enforced</span>
                        </div>
                      </div>
                    ))}
                  </section>
                </>
              )}
            </>
          )}
        </div>
      </main>

      {selectedWorkOrder && (
        <div
          className="off-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedWorkOrder(null);
              setActionError("");
            }
          }}
        >
          <div className="off-detail-modal">
            <div className="off-modal-header">
              <div>
                <span>WORK ORDER DETAILS</span>
                <h2>{selectedWorkOrder.work_order_id}</h2>
              </div>
              <button onClick={() => setSelectedWorkOrder(null)}>
                <X size={18} />
              </button>
            </div>

            <h3>
              {selectedWorkOrder.grievance?.subcategory ||
                selectedWorkOrder.task_description ||
                "Department Work Order"}
            </h3>

            <p className="off-modal-summary">
              {selectedWorkOrder.grievance?.ai_summary ||
                selectedWorkOrder.task_description ||
                "No additional grievance summary available."}
            </p>

            <div className="off-modal-fields">
              <div>
                <label>Grievance ID</label>
                <strong>{selectedWorkOrder.grievance?.grievance_id || "—"}</strong>
              </div>
              <div>
                <label>Department</label>
                <strong>{selectedWorkOrder.department_name || "—"}</strong>
              </div>
              <div>
                <label>Priority</label>
                <strong>{selectedWorkOrder.priority || "—"}</strong>
              </div>
              <div>
                <label>Work Order Status</label>
                <strong>{formatStatus(selectedWorkOrder.status)}</strong>
              </div>
              <div>
                <label>Assigned Officer</label>
                <strong>
                  {isAssignedToCurrentUser(selectedWorkOrder)
                    ? "You"
                    : getId(selectedWorkOrder.assigned_officer) || "Unassigned"}
                </strong>
              </div>
              <div>
                <label>Due Date</label>
                <strong>{formatDate(selectedWorkOrder.due_date)}</strong>
              </div>
            </div>

            {selectedWorkOrder.grievance?.human_review_required && (
              <div className="off-modal-policy">
                <AlertTriangle size={19} />
                <div>
                  <strong>Human review required</strong>
                  <p>
                    This grievance is flagged for human review. Normal work-order
                    processing is restricted by the backend.
                  </p>
                </div>
              </div>
            )}

            <label className="off-action-label">Available action</label>

            <div className="off-modal-actions">
              {selectedWorkOrder.status === "CREATED" &&
                !selectedWorkOrder.assigned_officer && (
                  <button
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      handleWorkOrderAction(selectedWorkOrder, "accept")
                    }
                  >
                    <CheckCircle2 size={15} />
                    {busyAction === `accept-${selectedWorkOrder.work_order_id}`
                      ? "Accepting..."
                      : "Accept Work Order"}
                  </button>
                )}

              {selectedWorkOrder.status === "ACCEPTED" &&
                isAssignedToCurrentUser(selectedWorkOrder) && (
                  <button
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      handleWorkOrderAction(selectedWorkOrder, "start")
                    }
                  >
                    <Activity size={15} />
                    {busyAction === `start-${selectedWorkOrder.work_order_id}`
                      ? "Starting..."
                      : "Start Work"}
                  </button>
                )}

              {selectedWorkOrder.status === "IN_PROGRESS" &&
                isAssignedToCurrentUser(selectedWorkOrder) && (
                  <button
                    disabled={Boolean(busyAction)}
                    onClick={() => setResolutionText("")}
                  >
                    <FileCheck2 size={15} />
                    Resolution Form Below
                  </button>
                )}
            </div>

            {selectedWorkOrder.status === "IN_PROGRESS" &&
              isAssignedToCurrentUser(selectedWorkOrder) && (
                <>
                  <label className="off-action-label">
                    Resolution description (10–2000 characters)
                  </label>
                  <textarea
                    value={resolutionText}
                    onChange={(event) => setResolutionText(event.target.value)}
                    rows={5}
                    maxLength={2000}
                    placeholder="Describe the work performed and the proposed resolution..."
                    style={{
                      width: "100%",
                      marginTop: 9,
                      padding: 12,
                      border: "1px solid #dce6e9",
                      borderRadius: 8,
                      resize: "vertical",
                      font: "inherit",
                      fontSize: 12,
                    }}
                  />
                  <div className="off-modal-actions">
                    <button
                      disabled={Boolean(busyAction)}
                      onClick={submitResolution}
                    >
                      <FileCheck2 size={15} />
                      Submit for Human Review
                    </button>
                  </div>
                </>
              )}

            {selectedWorkOrder.status === "COMPLETED" && (
              selectedWorkOrder.grievance?.status === "RESOLVED" ||
              selectedWorkOrder.grievance_status === "RESOLVED" ? (
                <div className="off-alert-item blue-alert" style={{ background: "#dcfce7", borderColor: "#86efac", color: "#166534" }}>
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>Grievance RESOLVED (Resolution APPROVED)</strong>
                    <p>
                      Approved at: {formatDate(selectedWorkOrder.grievance?.resolved_at || selectedWorkOrder.grievance?.resolution_reviewed_at)}
                      {selectedWorkOrder.grievance?.resolution_review_note
                        ? ` · Note: ${selectedWorkOrder.grievance.resolution_review_note}`
                        : ""}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="off-blocked-note">
                  Work order completed. The grievance resolution must pass human
                  review before the grievance can become RESOLVED.
                </p>
              )
            )}

            {selectedWorkOrder.status !== "CREATED" &&
              selectedWorkOrder.status !== "ACCEPTED" &&
              selectedWorkOrder.status !== "IN_PROGRESS" &&
              selectedWorkOrder.status !== "COMPLETED" && (
                <p className="off-blocked-note">
                  No further officer action is available for this work-order status.
                </p>
              )}

            {selectedWorkOrder.status === "ACCEPTED" &&
              !isAssignedToCurrentUser(selectedWorkOrder) && (
                <p className="off-blocked-note">
                  This work order is assigned to another officer.
                </p>
              )}
          </div>
        </div>
      )}

      {selectedReview && (
        <div
          className="off-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedReview(null);
              setActionError("");
            }
          }}
        >
          <div className="off-detail-modal">
            <div className="off-modal-header">
              <div>
                <span>RESOLUTION REVIEW</span>
                <h2>{selectedReview.grievance_id}</h2>
              </div>
              <button onClick={() => setSelectedReview(null)}>
                <X size={18} />
              </button>
            </div>

            <h3>{selectedReview.subcategory || selectedReview.category_id}</h3>
            <p className="off-modal-summary">
              {selectedReview.ai_summary || "No grievance summary available."}
            </p>

            <div className="off-modal-fields">
              <div>
                <label>Priority</label>
                <strong>{selectedReview.priority || "—"}</strong>
              </div>
              <div>
                <label>Resolution Status</label>
                <strong>{formatStatus(selectedReview.resolution_status)}</strong>
              </div>
              <div>
                <label>Submitted By</label>
                <strong>
                  {isOwnReview(selectedReview)
                    ? "You"
                    : getId(selectedReview.resolution_submitted_by) || "Officer"}
                </strong>
              </div>
              <div>
                <label>Submitted At</label>
                <strong>{formatDate(selectedReview.resolution_submitted_at)}</strong>
              </div>
            </div>

            <label className="off-action-label">Submitted Resolution</label>
            <p className="off-modal-summary">
              {selectedReview.resolution_text || "No resolution text supplied."}
            </p>

            {isOwnReview(selectedReview) ? (
              <p className="off-blocked-note">
                You submitted this resolution. Backend policy prevents you from
                reviewing your own submission.
              </p>
            ) : (
              <>
                <label className="off-action-label">
                  Review note (required for rejection; 10–1000 characters)
                </label>
                <textarea
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="Add a review note..."
                  style={{
                    width: "100%",
                    marginTop: 9,
                    padding: 12,
                    border: "1px solid #dce6e9",
                    borderRadius: 8,
                    resize: "vertical",
                    font: "inherit",
                    fontSize: 12,
                  }}
                />
                <div className="off-modal-actions">
                  <button
                    disabled={Boolean(busyAction)}
                    onClick={() => reviewResolution(selectedReview, "approve")}
                  >
                    <CheckCircle2 size={15} />
                    Approve Resolution
                  </button>
                  <button
                    disabled={Boolean(busyAction)}
                    onClick={() => reviewResolution(selectedReview, "reject")}
                    style={{ background: "#b94e4e", borderColor: "#b94e4e" }}
                  >
                    <XCircle size={15} />
                    Reject Resolution
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {slaTarget && (
        <div
          className="off-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSlaTarget(null);
              setActionError("");
            }
          }}
        >
          <div className="off-detail-modal">
            <div className="off-modal-header">
              <div>
                <span>PERSISTENT SLA ALERT</span>
                <h2>{formatStatus(slaTarget.alert_type)}</h2>
              </div>
              <button onClick={() => setSlaTarget(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="off-modal-fields">
              <div>
                <label>Grievance Record ID</label>
                <strong>{getId(slaTarget.grievance_id)}</strong>
              </div>
              <div>
                <label>Alert Status</label>
                <strong>{formatStatus(slaTarget.status)}</strong>
              </div>
              <div>
                <label>SLA Deadline</label>
                <strong>{formatDate(slaTarget.sla_deadline)}</strong>
              </div>
              <div>
                <label>Last Detected</label>
                <strong>{formatDate(slaTarget.last_detected_at)}</strong>
              </div>
            </div>

            <div className="off-modal-actions">
              <button
                disabled={Boolean(busyAction)}
                onClick={() => updateSLAStatus(slaTarget, "acknowledge")}
              >
                <CheckCircle2 size={15} />
                Acknowledge Alert
              </button>
            </div>

            <label className="off-action-label">
              Resolution note (required to resolve)
            </label>
            <textarea
              value={slaNote}
              onChange={(event) => setSlaNote(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Explain how this SLA alert was addressed..."
              style={{
                width: "100%",
                marginTop: 9,
                padding: 12,
                border: "1px solid #dce6e9",
                borderRadius: 8,
                resize: "vertical",
                font: "inherit",
                fontSize: 12,
              }}
            />
            <div className="off-modal-actions">
              <button
                disabled={Boolean(busyAction)}
                onClick={() => updateSLAStatus(slaTarget, "resolve")}
              >
                <CheckCircle2 size={15} />
                Resolve SLA Alert
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
