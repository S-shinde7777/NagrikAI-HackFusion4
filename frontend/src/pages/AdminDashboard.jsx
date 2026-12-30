import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import HumanReviewQueue from "../components/HumanReviewQueue";
import ExtensionsHub from "../components/ExtensionsHub";

import {
  LayoutDashboard,
  Users,
  Building2,
  Tags,
  Clock3,
  Settings,
  ShieldCheck,
  Bell,
  Search,
  Plus,
  Menu,
  X,
  TrendingUp,
  CheckCircle2,
  ClipboardCheck,
  Power,
  Pencil,
  LogOut,
} from "lucide-react";

import "./AdminDashboard.css";

const menuItems = [
  { id: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { id: "officers", label: "Officer Management", icon: Users },
  { id: "departments", label: "Departments", icon: Building2 },
  { id: "categories", label: "Categories", icon: Tags },
  { id: "sla", label: "SLA Configuration", icon: Clock3 },
  { id: "duplicates", label: "Duplicate Review", icon: Tags },
  { id: "humanReviews", label: "Human Review Queue", icon: ShieldCheck },
  { id: "resolutionReviews", label: "Resolution Reviews", icon: ClipboardCheck },
  { id: "extensions", label: "HackFusion Extensions", icon: ShieldCheck },
  { id: "settings", label: "System Settings", icon: Settings },
];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [activePage, setActivePage] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [officers, setOfficers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [duplicateGroups, setDuplicateGroups] = useState([]);
  const [duplicateLoading, setDuplicateLoading] = useState(false);
  const [duplicateError, setDuplicateError] = useState("");
  const [duplicatePage, setDuplicatePage] = useState(1);
  const [duplicatePagination, setDuplicatePagination] = useState(null);
  const [duplicateActionId, setDuplicateActionId] = useState(null);

  const [pendingResolutions, setPendingResolutions] = useState([]);
  const [resolutionHistory, setResolutionHistory] = useState([]);
  const [resolutionReviewLoading, setResolutionReviewLoading] = useState(false);
  const [resolutionReviewError, setResolutionReviewError] = useState("");
  const [resolutionActionId, setResolutionActionId] = useState(null);

  const [slaOverview, setSlaOverview] = useState(null);
  const [slaGeneratedAt, setSlaGeneratedAt] = useState(null);
  const [slaLoading, setSlaLoading] = useState(false);
  const [slaMonitoring, setSlaMonitoring] = useState(false);
  const [slaError, setSlaError] = useState("");

  const [predictiveData, setPredictiveData] = useState(null);
  const [predictiveLoading, setPredictiveLoading] = useState(false);
  const [predictiveError, setPredictiveError] = useState("");

  const [loadingData, setLoadingData] = useState(true);
  const [apiError, setApiError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    department_id: "",
  });


  const [settings, setSettings] = useState({
    notifications: true,
    duplicateDetection: true,
    humanReview: true,
    maintenanceMode: false,
  });

  // Load actual database records from backend.
  const loadAdminData = async () => {
    try {
      setLoadingData(true);
      setApiError("");

      const [officerResponse, departmentResponse, categoryResponse] =
        await Promise.all([
          api.get("/admin/officers"),
          api.get("/departments"),
          api.get("/categories"),
        ]);

      if (
        !officerResponse.data?.success ||
        !departmentResponse.data?.success ||
        !categoryResponse.data?.success
      ) {
        throw new Error("Unable to load admin dashboard data.");
      }

      const formattedOfficers = (officerResponse.data.officers || []).map(
        (officer) => ({
          id: officer._id,
          name: officer.name,
          email: officer.email,
          department: officer.department_name,
          department_id: officer.department_id,
          status: officer.is_active ? "Active" : "Inactive",
        }),
      );

      const formattedDepartments = (departmentResponse.data.data || []).map(
        (department) => ({
          id: department.department_id,
          department_id: department.department_id,
          name: department.department_name,
          service_scope: department.service_scope || "",
          officers: formattedOfficers.filter(
            (officer) => officer.department_id === department.department_id,
          ).length,
        }),
      );

      const formattedCategories = (categoryResponse.data.data || []).map(
        (category) => ({
          id: category.category_id,
          category_id: category.category_id,
          category: category.category,
          subcategory: category.subcategory,
          responsible_department_id: category.responsible_department_id,
          responsible_department: category.responsible_department,
          sla_days: category.sla_days,
        }),
      );

      setOfficers(formattedOfficers);
      setDepartments(formattedDepartments);
      setCategories(formattedCategories);
    } catch (error) {
      console.error("Admin dashboard loading error:", error);

      setApiError(
        error.response?.data?.message ||
          error.message ||
          "Failed to load dashboard data.",
      );
    } finally {
      setLoadingData(false);
    }
  };

  // Load pending duplicate groups from backend.
  const loadDuplicateGroups = async (page = duplicatePage) => {
    try {
      setDuplicateLoading(true);
      setDuplicateError("");

      const response = await api.get(
        `/admin/duplicate-groups?page=${page}&limit=10`,
      );

      if (!response.data?.success) {
        throw new Error("Unable to load duplicate groups.");
      }

      setDuplicateGroups(response.data.groups || []);
      setDuplicatePagination(response.data.pagination || null);
      setDuplicatePage(page);
    } catch (error) {
      console.error("Duplicate groups loading error:", error);

      setDuplicateError(
        error.response?.data?.message ||
          error.message ||
          "Failed to load duplicate groups.",
      );
    } finally {
      setDuplicateLoading(false);
    }
  };

  // Review a duplicate group.
  const reviewDuplicateGroup = async (groupId, decision) => {
    const reviewNote = window.prompt(
      `Optional review note for ${decision.toLowerCase()} (max 500 characters):`,
    );

    if (reviewNote === null) return;

    if (reviewNote.length > 500) {
      showNotice("Review note cannot exceed 500 characters.");
      return;
    }

    try {
      setDuplicateActionId(groupId);
      setDuplicateError("");

      const response = await api.patch(
        `/admin/duplicate-groups/${encodeURIComponent(groupId)}/review`,
        {
          decision,
          review_note: reviewNote.trim(),
        },
      );

      if (!response.data?.success) {
        throw new Error("Duplicate group review failed.");
      }

      showNotice(response.data.message || "Duplicate group reviewed.");
      await loadDuplicateGroups(duplicatePage);
    } catch (error) {
      console.error("Duplicate review error:", error);

      setDuplicateError(
        error.response?.data?.message ||
          error.message ||
          "Unable to review duplicate group.",
      );
    } finally {
      setDuplicateActionId(null);
    }
  };

  // Load pending resolution proposals from the backend.
  const loadPendingResolutions = async () => {
    try {
      setResolutionReviewLoading(true);
      setResolutionReviewError("");

      const [response, historyRes] = await Promise.all([
        api.get("/resolution-review/pending?page=1&limit=20"),
        api.get("/resolution-review/history?page=1&limit=20"),
      ]);

      if (!response.data?.success) {
        throw new Error("Unable to load pending resolutions.");
      }

      setPendingResolutions(response.data.pending_resolutions || []);
      setResolutionHistory(historyRes.data?.history || []);
    } catch (error) {
      console.error("Pending resolutions loading error:", error);

      setResolutionReviewError(
        error.response?.data?.message ||
          error.message ||
          "Failed to load pending resolutions.",
      );
    } finally {
      setResolutionReviewLoading(false);
    }
  };

  // Approve or reject an officer-submitted resolution.
  const reviewResolution = async (grievanceId, decision) => {
    let reviewNote;

    if (decision === "approve") {
      const enteredNote = window.prompt(
        "Optional approval note (maximum 1000 characters):",
      );

      if (enteredNote === null) return;

      if (enteredNote.trim().length > 1000) {
        showNotice("Approval note cannot exceed 1000 characters.");
        return;
      }

      reviewNote = enteredNote.trim();
    } else {
      const enteredNote = window.prompt(
        "Enter the rejection reason (10?1000 characters):",
      );

      if (enteredNote === null) return;

      if (
        enteredNote.trim().length < 10 ||
        enteredNote.trim().length > 1000
      ) {
        showNotice("Rejection reason must contain 10?1000 characters.");
        return;
      }

      reviewNote = enteredNote.trim();
    }

    try {
      setResolutionActionId(grievanceId);
      setResolutionReviewError("");

      const response = await api.patch(
        `/resolution-review/${encodeURIComponent(grievanceId)}/${decision}`,
        { review_note: reviewNote },
      );

      if (!response.data?.success) {
        throw new Error("Resolution review action failed.");
      }

      showNotice(
        response.data.message || "Resolution review completed.",
      );

      await loadPendingResolutions();
    } catch (error) {
      console.error("Resolution review action error:", error);

      setResolutionReviewError(
        error.response?.data?.message ||
          error.message ||
          "Unable to complete resolution review.",
      );
    } finally {
      setResolutionActionId(null);
    }
  };

  const loadSLAData = async () => {
    try {
      setSlaLoading(true);
      setSlaError("");

      const response = await api.get("/sla/overview");

      if (!response.data?.success) {
        throw new Error("Unable to load SLA overview.");
      }

      setSlaOverview(response.data.data || null);
      setSlaGeneratedAt(response.data.generated_at || null);
    } catch (error) {
      setSlaError(
        error.response?.data?.message ||
          error.message ||
          "Failed to load SLA overview.",
      );
    } finally {
      setSlaLoading(false);
    }
  };

  const runSLAMonitor = async () => {
    try {
      setSlaMonitoring(true);
      setSlaError("");

      const response = await api.post("/sla/monitor");

      if (!response.data?.success) {
        throw new Error("SLA monitoring failed.");
      }

      await loadSLAData();
      showNotice(response.data.message || "SLA monitoring completed.");
    } catch (error) {
      setSlaError(
        error.response?.data?.message ||
          error.message ||
          "Unable to run SLA monitoring.",
      );
    } finally {
      setSlaMonitoring(false);
    }
  };

  const loadPredictiveAnalysis = async () => {
    try {
      setPredictiveLoading(true);
      setPredictiveError("");

      const response = await api.get("/sla/predictive-analysis");

      if (!response.data?.success) {
        throw new Error("Unable to load predictive analysis.");
      }

      setPredictiveData(response.data.data || null);
    } catch (error) {
      setPredictiveError(
        error.response?.data?.message ||
          error.message ||
          "Failed to load predictive analysis.",
      );
    } finally {
      setPredictiveLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAdminData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const openAddForm = () => {
    if (departments.length === 0) {
      showNotice("No departments are available.");
      return;
    }

    setEditingId(null);

    setForm({
      name: "",
      email: "",
      password: "",
      department_id: departments[0].department_id,
    });

    setShowForm(true);
  };

  const editOfficer = (officer) => {
    setEditingId(officer.id);

    setForm({
      name: officer.name,
      email: officer.email,
      password: "",
      department_id: officer.department_id,
    });

    setShowForm(true);
  };

  const saveOfficer = async (event) => {
    event.preventDefault();

    if (!form.department_id) {
      showNotice("Please select a department.");
      return;
    }

    if (!editingId && form.password.length < 8) {
      showNotice("Password must contain at least 8 characters.");
      return;
    }

    try {
      setActionLoading(true);

      if (editingId) {
        const response = await api.patch(
          `/admin/officers/${editingId}/department`,
          { department_id: form.department_id },
        );

        if (!response.data?.success) {
          throw new Error("Department reassignment failed.");
        }

        showNotice("Officer department updated successfully.");
      } else {
        const response = await api.post("/admin/officers", {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          department_id: form.department_id,
        });

        if (!response.data?.success) {
          throw new Error("Officer creation failed.");
        }

        showNotice("Officer account created successfully.");
      }

      setShowForm(false);
      setEditingId(null);

      await loadAdminData();
    } catch (error) {
      console.error("Officer save error:", error);

      showNotice(
        error.response?.data?.message ||
          error.message ||
          "Unable to save Officer.",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const toggleOfficer = async (officer) => {
    const newStatus = officer.status !== "Active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        newStatus ? "activate" : "deactivate"
      } ${officer.name}'s account?`,
    );

    if (!confirmed) return;

    try {
      setActionLoading(true);

      const response = await api.patch(`/admin/officers/${officer.id}/status`, {
        is_active: newStatus,
      });

      if (!response.data?.success) {
        throw new Error("Officer status update failed.");
      }

      await loadAdminData();

      showNotice(
        newStatus
          ? "Officer account activated successfully."
          : "Officer account deactivated successfully.",
      );
    } catch (error) {
      console.error("Officer status error:", error);

      showNotice(
        error.response?.data?.message || "Unable to update Officer status.",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const filteredOfficers = officers.filter((officer) =>
    `${officer.name} ${officer.email} ${officer.department}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const filteredCategories = categories.filter((category) =>
    [
      category.category_id,
      category.category,
      category.subcategory,
      category.responsible_department,
      category.responsible_department_id,
    ]
      .join(" ")
      .toLowerCase()
      .includes(categorySearch.toLowerCase()),
  );

  const pageTitle = menuItems.find((item) => item.id === activePage)?.label;

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const renderOverview = () => (
    <>
      <div className="admin-welcome">
        <div>
          <h2>Dashboard Overview</h2>
          <p>Monitor and manage your NagrikAI grievance redressal system.</p>
        </div>

        <span className="admin-workspace-badge">ADMIN WORKSPACE</span>
      </div>

      <div className="admin-stats">
        <Stat
          icon={Users}
          title="Total Officers"
          value={officers.length}
          color="blue"
        />

        <Stat
          icon={Building2}
          title="Departments"
          value={departments.length}
          color="purple"
        />

        <Stat
          icon={Tags}
          title="Categories"
          value={categories.length}
          color="orange"
        />

        <Stat
          icon={CheckCircle2}
          title="Active Officers"
          value={
            officers.filter((officer) => officer.status === "Active").length
          }
          color="green"
        />
      </div>

      <div className="admin-overview-grid">
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h3>Officer Overview</h3>
              <p>Registered officer accounts</p>
            </div>

            <button
              className="admin-text-btn"
              onClick={() => setActivePage("officers")}
            >
              View all →
            </button>
          </div>

          {officers.length === 0 ? (
            <p className="admin-empty">No officer accounts created yet.</p>
          ) : (
            officers.slice(0, 4).map((officer) => (
              <div className="admin-overview-officer" key={officer.id}>
                <div className="admin-avatar">
                  {officer.name.charAt(0).toUpperCase()}
                </div>

                <div className="admin-officer-info">
                  <strong>{officer.name}</strong>
                  <small>{officer.department}</small>
                </div>

                <Status value={officer.status} />
              </div>
            ))
          )}
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h3>Department Overview</h3>
              <p>Registered departments</p>
            </div>
          </div>

          {departments.map((department) => (
            <div
              className="admin-department-row"
              key={department.department_id}
            >
              <div>
                <strong>{department.name}</strong>
                <small>{department.department_id}</small>
              </div>

              <span>{department.officers} Officers</span>
            </div>
          ))}
        </section>
      </div>

      <section className="admin-panel admin-note">
        <ShieldCheck size={24} />

        <div>
          <strong>Safety and governance</strong>
          <p>
            Human review, identity protection and manual officer decisions must
            be respected. AI must not automatically close sensitive grievances.
          </p>
        </div>
      </section>
    </>
  );

  const renderOfficers = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading admin-management-heading">
        <div>
          <h3>Officer Management</h3>
          <p>Create officer accounts and manage their department and status.</p>
        </div>

        <button
          className="admin-primary-btn"
          onClick={openAddForm}
          disabled={actionLoading}
        >
          <Plus size={17} /> Add Officer
        </button>
      </div>

      <div className="admin-toolbar">
        <div className="admin-search">
          <Search size={18} />
          <input
            placeholder="Search officer, email or department..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>OFFICER</th>
              <th>EMAIL</th>
              <th>DEPARTMENT</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>

          <tbody>
            {filteredOfficers.map((officer) => (
              <tr key={officer.id}>
                <td>
                  <strong>{officer.name}</strong>
                </td>
                <td>{officer.email}</td>
                <td>{officer.department}</td>
                <td>
                  <Status value={officer.status} />
                </td>
                <td>
                  <div className="admin-row-actions">
                    <button
                      title="Change department"
                      onClick={() => editOfficer(officer)}
                      disabled={actionLoading}
                    >
                      <Pencil size={16} />
                    </button>

                    <button
                      title={
                        officer.status === "Active"
                          ? "Deactivate Officer"
                          : "Activate Officer"
                      }
                      onClick={() => toggleOfficer(officer)}
                      disabled={actionLoading}
                    >
                      <Power size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {filteredOfficers.length === 0 && (
              <tr>
                <td colSpan="5" className="admin-empty">
                  {search
                    ? "No matching officers found."
                    : "No officer accounts found. Create the first Officer account."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="admin-footnote">
        Officer accounts and status are synchronized with the backend database.
      </p>
    </section>
  );

  const renderDepartments = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Department Management</h3>
          <p>Departments retrieved from the backend database.</p>
        </div>
      </div>

      <div className="admin-card-grid">
        {departments.map((department) => (
          <div className="admin-department-card" key={department.department_id}>
            <div className="admin-dept-icon">
              <Building2 />
            </div>

            <h3>{department.name}</h3>
            <p>{department.department_id}</p>

            {department.service_scope && <p>{department.service_scope}</p>}

            <strong>{department.officers} Officers</strong>
          </div>
        ))}
      </div>

      {departments.length === 0 && (
        <p className="admin-empty">No departments available.</p>
      )}

      <p className="admin-footnote">
        Department records are read-only in this dashboard.
      </p>
    </section>
  );

  const renderCategories = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading admin-management-heading">
        <div>
          <h3>Grievance Categories</h3>
          <p>All categories retrieved from the NagrikAI backend database.</p>
        </div>

        <span className="admin-workspace-badge">
          {categories.length} DATABASE RECORDS
        </span>
      </div>

      <div className="admin-toolbar">
        <div className="admin-search">
          <Search size={18} />

          <input
            placeholder="Search ID, category, subcategory or department..."
            value={categorySearch}
            onChange={(event) => setCategorySearch(event.target.value)}
          />
        </div>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>CATEGORY ID</th>
              <th>CATEGORY</th>
              <th>SUBCATEGORY</th>
              <th>RESPONSIBLE DEPARTMENT</th>
              <th>DEPARTMENT ID</th>
              <th>SLA</th>
            </tr>
          </thead>

          <tbody>
            {filteredCategories.map((category) => (
              <tr key={category.category_id}>
                <td>
                  <strong>{category.category_id}</strong>
                </td>

                <td>
                  <strong>{category.category}</strong>
                </td>

                <td>{category.subcategory}</td>

                <td>{category.responsible_department}</td>

                <td>{category.responsible_department_id}</td>

                <td>
                  <Status value={`${category.sla_days} Days`} />
                </td>
              </tr>
            ))}

            {filteredCategories.length === 0 && (
              <tr>
                <td colSpan="6" className="admin-empty">
                  {categorySearch
                    ? "No matching categories found."
                    : "No category records returned by the backend."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="admin-footnote">
        Showing {filteredCategories.length} of {categories.length} backend
        category records. Category records are read-only in this dashboard.
      </p>
    </section>
  );

  const renderSLA = () => {
    const overviewCards = [
      { label: "Total Monitored", value: slaOverview?.total ?? 0 },
      { label: "Overdue", value: slaOverview?.overdue ?? 0 },
      { label: "Due Today", value: slaOverview?.due_today ?? 0 },
      { label: "Due Soon", value: slaOverview?.due_soon ?? 0 },
      { label: "Within SLA", value: slaOverview?.within_sla ?? 0 },
      { label: "Not Available", value: slaOverview?.not_available ?? 0 },
    ];

    const riskSummary = predictiveData?.risk_summary;
    const insights = predictiveData?.intelligence_insights;
    const visibleRiskAlerts = (predictiveData?.risk_alerts || []).filter(
      (alert) => !alert.protected_record,
    );

    return (
      <>
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h3>Live SLA Monitoring</h3>
              <p>
                Backend-generated service-level status for active citizen-confirmed grievances.
              </p>
            </div>

            <button
              className="admin-primary-btn"
              onClick={runSLAMonitor}
              disabled={slaMonitoring || slaLoading}
            >
              {slaMonitoring ? "Monitoring..." : "Run SLA Monitor"}
            </button>
          </div>

          {slaError && (
            <div className="admin-note">
              <ShieldCheck size={22} />
              <p>{slaError}</p>
            </div>
          )}

          {slaLoading ? (
            <p className="admin-empty">Loading SLA overview...</p>
          ) : slaOverview ? (
            <>
              <div className="admin-card-grid">
                {overviewCards.map((item) => (
                  <div className="admin-panel" key={item.label}>
                    <p>{item.label}</p>
                    <h2>{item.value}</h2>
                  </div>
                ))}
              </div>

              <p className="admin-footnote">
                Last generated:{" "}
                {slaGeneratedAt
                  ? new Date(slaGeneratedAt).toLocaleString()
                  : "Not available"}
              </p>
            </>
          ) : (
            <p className="admin-empty">
              SLA overview is not available. Try refreshing.
            </p>
          )}

          <div className="admin-panel-heading">
            <div>
              <h3>Predictive Intelligence</h3>
              <p>
                AI-assisted operational risk indicators and recurring grievance patterns.
              </p>
            </div>

            <button
              className="admin-primary-btn"
              onClick={loadPredictiveAnalysis}
              disabled={predictiveLoading}
            >
              {predictiveLoading ? "Analyzing..." : "Run Predictive Analysis"}
            </button>
          </div>

          {predictiveError && (
            <div className="admin-note">
              <p>{predictiveError}</p>
            </div>
          )}

          {predictiveLoading ? (
            <p className="admin-empty">Analyzing grievance patterns...</p>
          ) : predictiveData ? (
            <>
              <div className="admin-card-grid">
                {[
                  ["Open Grievances", riskSummary?.total_open_grievances],
                  ["Overdue", riskSummary?.overdue_count],
                  ["Due Today", riskSummary?.due_today_count],
                  ["Due Soon", riskSummary?.due_soon_count],
                  ["High / Critical Risk", riskSummary?.high_or_critical_risk_count],
                  ["Recurring Patterns", riskSummary?.recurring_pattern_count],
                ].map(([label, value]) => (
                  <div className="admin-panel" key={label}>
                    <p>{label}</p>
                    <h2>{value ?? 0}</h2>
                  </div>
                ))}
              </div>

              <div className="admin-panel">
                <div className="admin-panel-heading">
                  <div>
                    <h3>AI Intelligence Insights</h3>
                    <p>
                      Analysis window: {predictiveData.analysis_window_days ?? "N/A"} days
                    </p>
                  </div>
                </div>

                <p>{insights?.summary || "No summary available."}</p>

                {insights?.recommendations?.length > 0 && (
                  <>
                    <h4>Recommendations</h4>
                    <ul>
                      {insights.recommendations.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}

                {insights?.limitations?.length > 0 && (
                  <>
                    <h4>Limitations</h4>
                    <ul>
                      {insights.limitations.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              <div className="admin-panel">
                <div className="admin-panel-heading">
                  <div>
                    <h3>Recurring Grievance Patterns</h3>
                    <p>Repeated category and locality combinations.</p>
                  </div>
                </div>

                {(predictiveData.recurring_patterns || []).length === 0 ? (
                  <p className="admin-empty">No recurring patterns detected.</p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Category</th>
                          <th>Taluka</th>
                          <th>Complaint Count</th>
                        </tr>
                      </thead>
                      <tbody>
                        {predictiveData.recurring_patterns.map((pattern, index) => (
                          <tr key={`${pattern.category_id}-${pattern.taluka || pattern.broad_location_taluka}-${index}`}>
                            <td>{pattern.category_id || "N/A"}</td>
                            <td>{pattern.taluka || pattern.broad_location_taluka || "N/A"}</td>
                            <td>{pattern.complaint_count ?? 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="admin-panel">
                <div className="admin-panel-heading">
                  <div>
                    <h3>Individual Risk Indicators</h3>
                    <p>Operational risk scores, not guaranteed predictions.</p>
                  </div>
                </div>

                {visibleRiskAlerts.length === 0 ? (
                  <p className="admin-empty">
                    No non-protected individual risk alerts available.
                  </p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Grievance</th>
                          <th>Risk Level</th>
                          <th>Risk Score</th>
                          <th>SLA Status</th>
                          <th>Days Remaining</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRiskAlerts.map((alert, index) => (
                          <tr key={alert.grievance_id || index}>
                            <td>{alert.grievance_id || "N/A"}</td>
                            <td>
                              <span className={`admin-status ${(alert.risk_level || "").toLowerCase()}`}>
                                {alert.risk_level || "N/A"}
                              </span>
                            </td>
                            <td>{alert.risk_score ?? "N/A"}</td>
                            <td>{alert.sla_status || "N/A"}</td>
                            <td>{alert.days_remaining ?? "N/A"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <p className="admin-footnote">
                Generated by {predictiveData.agent_name || "Predictive Intelligence Agent"}.
                Risk indicators support administrative review and do not replace human decisions.
              </p>
            </>
          ) : (
            <p className="admin-empty">
              Predictive analysis has not been loaded yet.
            </p>
          )}
        </section>
      </>
    );
  };
  const renderDuplicates = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Duplicate Grievance Review</h3>
          <p>
            Review AI-detected duplicate grievance groups before confirming or
            rejecting them.
          </p>
        </div>

        <button
          className="admin-primary-btn"
          onClick={() => loadDuplicateGroups(duplicatePage)}
          disabled={duplicateLoading}
        >
          {duplicateLoading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {duplicateError && (
        <div className="admin-note">
          <p>{duplicateError}</p>
        </div>
      )}

      {duplicateLoading ? (
        <p className="admin-empty">Loading duplicate groups...</p>
      ) : duplicateGroups.length === 0 ? (
        <p className="admin-empty">No pending duplicate groups found.</p>
      ) : (
        <div className="admin-card-grid">
          {duplicateGroups.map((group) => (
            <div className="admin-panel" key={group.duplicate_group_id}>
              <div className="admin-panel-heading">
                <div>
                  <h3>Group: {group.duplicate_group_id}</h3>
                  <p>{group.member_count} grievance members</p>
                </div>

                <span className="admin-status medium">Pending Review</span>
              </div>

              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Grievance ID</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Location</th>
                    </tr>
                  </thead>

                  <tbody>
                    {group.members.map((member) => (
                      <tr key={member.grievance_id}>
                        <td>
                          <strong>{member.grievance_id}</strong>
                        </td>

                        <td>{member.category_id || "N/A"}</td>

                        <td>{member.status || "N/A"}</td>

                        <td>
                          {[
                            member.broad_location_locality,
                            member.broad_location_taluka,
                          ]
                            .filter(Boolean)
                            .join(", ") || "Not specified"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-row-actions">
                <button
                  className="admin-primary-btn"
                  disabled={duplicateActionId === group.duplicate_group_id}
                  onClick={() =>
                    reviewDuplicateGroup(group.duplicate_group_id, "CONFIRMED")
                  }
                >
                  Confirm Duplicate
                </button>

                <button
                  className="admin-primary-btn"
                  disabled={duplicateActionId === group.duplicate_group_id}
                  onClick={() =>
                    reviewDuplicateGroup(group.duplicate_group_id, "REJECTED")
                  }
                >
                  Reject Duplicate
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {duplicatePagination && duplicatePagination.total_pages > 1 && (
        <div className="admin-row-actions">
          <button
            className="admin-primary-btn"
            disabled={duplicatePage <= 1 || duplicateLoading}
            onClick={() => loadDuplicateGroups(duplicatePage - 1)}
          >
            Previous
          </button>

          <span>
            Page {duplicatePagination.page} of {duplicatePagination.total_pages}
          </span>

          <button
            className="admin-primary-btn"
            disabled={
              duplicatePage >= duplicatePagination.total_pages ||
              duplicateLoading
            }
            onClick={() => loadDuplicateGroups(duplicatePage + 1)}
          >
            Next
          </button>
        </div>
      )}

      <p className="admin-footnote">
        Duplicate decisions are recorded through backend audit logs.
      </p>
    </section>
  );

  const renderResolutionReviews = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Pending Resolution Reviews</h3>
          <p>
            Review officer-submitted resolutions before closing grievances.
          </p>
        </div>

        <button
          className="admin-primary-btn"
          onClick={loadPendingResolutions}
          disabled={resolutionReviewLoading}
        >
          {resolutionReviewLoading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {resolutionReviewError && (
        <div className="admin-note">
          <p>{resolutionReviewError}</p>
        </div>
      )}

      {resolutionReviewLoading ? (
        <p className="admin-empty">Loading pending resolutions...</p>
      ) : pendingResolutions.length === 0 ? (
        <p className="admin-empty">
          No pending resolution reviews found.
        </p>
      ) : (
        <div className="admin-card-grid">
          {pendingResolutions.map((item) => (
            <div className="admin-panel" key={item.grievance_id}>
              <div className="admin-panel-heading">
                <div>
                  <h3>{item.grievance_id}</h3>
                  <p>
                    {item.category_id || "Category unavailable"}
                    {item.subcategory ? ` ? ${item.subcategory}` : ""}
                  </p>
                </div>

                <span className="admin-status medium">
                  Pending Review
                </span>
              </div>

              <div className="admin-resolution-details">
                <p>
                  <strong>Priority:</strong>{" "}
                  {item.priority || "Not specified"}
                </p>

                <p>
                  <strong>Department:</strong>{" "}
                  {item.assigned_department_id || "Not assigned"}
                </p>

                <p>
                  <strong>Submitted:</strong>{" "}
                  {item.resolution_submitted_at
                    ? new Date(item.resolution_submitted_at).toLocaleString()
                    : "Date unavailable"}
                </p>

                <div className="admin-resolution-text">
                  <strong>Grievance Summary</strong>
                  <p>{item.ai_summary || "No summary available."}</p>
                </div>

                <div className="admin-resolution-text">
                  <strong>Officer's Submitted Resolution</strong>
                  <p>
                    {item.resolution_text || "No resolution text available."}
                  </p>
                </div>
              </div>

              <div className="admin-row-actions admin-resolution-actions">
                <button
                  className="admin-primary-btn"
                  disabled={resolutionActionId === item.grievance_id}
                  onClick={() =>
                    reviewResolution(item.grievance_id, "approve")
                  }
                >
                  {resolutionActionId === item.grievance_id
                    ? "Processing..."
                    : "Approve Resolution"}
                </button>

                <button
                  className="admin-primary-btn"
                  disabled={resolutionActionId === item.grievance_id}
                  onClick={() =>
                    reviewResolution(item.grievance_id, "reject")
                  }
                >
                  Reject Resolution
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div style={{ marginTop: 24 }}>
        <div className="admin-panel-heading">
          <div>
            <h3>Resolved & Reviewed History</h3>
            <p>{resolutionHistory.length} completed resolution review(s)</p>
          </div>
        </div>
        {resolutionHistory.length === 0 ? (
          <p className="admin-empty">No completed resolution reviews yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Grievance ID</th>
                  <th>Department</th>
                  <th>Grievance Status</th>
                  <th>Decision</th>
                  <th>Reviewed At</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {resolutionHistory.map((item) => (
                  <tr key={item.grievance_id}>
                    <td><strong>{item.grievance_id}</strong></td>
                    <td>{item.assigned_department_id || item.department_id || "—"}</td>
                    <td>
                      <span
                        className={`admin-status ${item.status === "RESOLVED" ? "active" : "medium"}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td><strong>{item.resolution_status}</strong></td>
                    <td>
                      {item.resolution_reviewed_at || item.resolved_at
                        ? new Date(item.resolution_reviewed_at || item.resolved_at).toLocaleString()
                        : "—"}
                    </td>
                    <td>{item.resolution_review_note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );

  const renderSettings = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>System Settings</h3>
          <p>Local workspace preferences.</p>
        </div>
      </div>

      <div className="admin-settings-list">
        {[
          ["notifications", "System Notifications", "Notification preference."],
          [
            "duplicateDetection",
            "Duplicate Detection",
            "Duplicate detection is governed by backend logic.",
          ],
          [
            "humanReview",
            "Mandatory Human Review",
            "Actual safety rules are enforced by the backend.",
          ],
          [
            "maintenanceMode",
            "Maintenance Mode",
            "Local workspace preference only.",
          ],
        ].map(([key, title, description]) => (
          <div className="admin-setting-row" key={key}>
            <div>
              <strong>{title}</strong>
              <small>{description}</small>
            </div>

            <button
              className={`admin-toggle ${settings[key] ? "enabled" : ""}`}
              onClick={() =>
                setSettings((prev) => ({
                  ...prev,
                  [key]: !prev[key],
                }))
              }
              aria-label={`Toggle ${title}`}
              aria-pressed={settings[key]}
            >
              <span />
            </button>
          </div>
        ))}
      </div>

      <p className="admin-footnote">
        These controls do not change backend security or AI policy settings.
      </p>
    </section>
  );

  return (
    <div className="admin-layout">
      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="admin-brand">
          <div className="admin-brand-icon">
            <ShieldCheck size={27} />
          </div>

          <div>
            <h2>
              Nagrik<span>AI</span>
            </h2>
            <small>ADMIN PORTAL</small>
          </div>

          <button
            className="admin-mobile-close"
            onClick={() => setSidebarOpen(false)}
          >
            <X />
          </button>
        </div>

        <div className="admin-menu-label">ADMIN WORKSPACE</div>

        <nav className="admin-nav">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                className={`admin-nav-item ${
                  activePage === item.id ? "active" : ""
                }`}
                onClick={() => {
                  setActivePage(item.id);
                  setSidebarOpen(false);
                  setSearch("");
                  setCategorySearch("");
                  setShowForm(false);

                  if (item.id === "duplicates") {
                    void loadDuplicateGroups(1);
                  }

                  if (item.id === "resolutionReviews") {
                    void loadPendingResolutions();
                  }

                  if (item.id === "sla") {
                    void loadSLAData();
                    void loadPredictiveAnalysis();
                  }
                }}
              >
                <Icon size={19} /> {item.label}
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar admin-profile-avatar">
              {(user?.name || "Admin").charAt(0).toUpperCase()}
            </div>

            <div>
              <strong>{user?.name || "System Admin"}</strong>
              <small>Administrator</small>
            </div>
          </div>

          <div className="admin-safety-label">
            <ShieldCheck size={15} /> Admin Access
          </div>

          <button className="admin-back-home" onClick={handleLogout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="admin-sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb">
            <button
              className="admin-mobile-menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu />
            </button>

            <span>Portal</span>
            <span>›</span>
            <strong>{pageTitle}</strong>
          </div>

          <div className="admin-topbar-right">
            <span className="admin-environment">
              <i /> CONNECTED
            </span>

            <button
              className="admin-notification"
              onClick={() => showNotice("No new notifications.")}
            >
              <Bell size={19} />
            </button>

            <div className="admin-top-avatar">
              {(user?.name || "AD").slice(0, 2).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="admin-content">
          {apiError && (
            <div className="admin-panel admin-note">
              <ShieldCheck size={24} />

              <div>
                <strong>Backend connection issue</strong>
                <p>{apiError}</p>

                <button
                  className="admin-primary-btn"
                  onClick={loadAdminData}
                  disabled={loadingData}
                >
                  Retry Loading
                </button>
              </div>
            </div>
          )}

          {loadingData ? (
            <section className="admin-panel">
              <p className="admin-empty">Loading admin dashboard data...</p>
            </section>
          ) : (
            <>
              {activePage === "overview" && renderOverview()}
              {activePage === "officers" && renderOfficers()}
              {activePage === "departments" && renderDepartments()}
              {activePage === "categories" && renderCategories()}
              {activePage === "sla" && renderSLA()}
              {activePage === "duplicates" && renderDuplicates()}
              {activePage === "resolutionReviews" && renderResolutionReviews()}
              {activePage === "humanReviews" && (
                <HumanReviewQueue
                  departments={departments}
                  categories={categories}
                  officers={officers}
                />
              )}
              {activePage === "extensions" && (
                <ExtensionsHub mode="admin" defaultTab="policies" />
              )}
              {activePage === "settings" && renderSettings()}
            </>
          )}
        </div>
      </main>

      {showForm && (
        <div
          className="admin-modal-backdrop"
          onClick={() => {
            if (!actionLoading) setShowForm(false);
          }}
        >
          <form
            className="admin-modal"
            onSubmit={saveOfficer}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="admin-modal-heading">
              <div>
                <h3>
                  {editingId
                    ? "Change Officer Department"
                    : "Create Officer Account"}
                </h3>

                <p>
                  {editingId
                    ? "Assign this officer to another department."
                    : "Create a new officer login account."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={actionLoading}
              >
                <X />
              </button>
            </div>

            {!editingId && (
              <>
                <label>Full Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="Enter full name"
                />

                <label>Email Address</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                  placeholder="Enter email address"
                />

                <label>Initial Password</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={form.password}
                  onChange={(event) =>
                    setForm({ ...form, password: event.target.value })
                  }
                  placeholder="Minimum 8 characters"
                />
              </>
            )}

            {editingId && (
              <>
                <label>Officer</label>
                <input value={form.name} disabled />

                <label>Email Address</label>
                <input value={form.email} disabled />
              </>
            )}

            <label>Department</label>

            <select
              required
              value={form.department_id}
              onChange={(event) =>
                setForm({
                  ...form,
                  department_id: event.target.value,
                })
              }
            >
              {departments.map((department) => (
                <option
                  key={department.department_id}
                  value={department.department_id}
                >
                  {department.name} ({department.department_id})
                </option>
              ))}
            </select>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-cancel-btn"
                onClick={() => setShowForm(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="admin-primary-btn"
                disabled={actionLoading}
              >
                {actionLoading
                  ? "Please wait..."
                  : editingId
                    ? "Update Department"
                    : "Create Officer"}
              </button>
            </div>

            {!editingId && (
              <p className="admin-footnote">
                The officer will be able to log in using these credentials.
              </p>
            )}
          </form>
        </div>
      )}

      {notice && <div className="admin-toast">{notice}</div>}
    </div>
  );
}

function Stat({ icon: Icon, title, value, color }) {
  return (
    <div className="admin-stat-card">
      <div className={`admin-stat-icon ${color}`}>
        <Icon size={23} />
      </div>

      <div>
        <span>{title}</span>
        <strong>{value}</strong>
        <small>Live database records</small>
      </div>

      <TrendingUp className="admin-stat-trend" size={18} />
    </div>
  );
}

function Status({ value }) {
  const type = value.toLowerCase().replaceAll(" ", "-");

  return <span className={`admin-status ${type}`}>{value}</span>;
}





