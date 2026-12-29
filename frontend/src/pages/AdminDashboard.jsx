
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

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

  const [slaDays, setSlaDays] = useState({
    High: 2,
    Medium: 5,
    Low: 7,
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

      const [
        officerResponse,
        departmentResponse,
        categoryResponse,
      ] = await Promise.all([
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

      const formattedOfficers = (
        officerResponse.data.officers || []
      ).map((officer) => ({
        id: officer._id,
        name: officer.name,
        email: officer.email,
        department: officer.department_name,
        department_id: officer.department_id,
        status: officer.is_active ? "Active" : "Inactive",
      }));

      const formattedDepartments = (
        departmentResponse.data.data || []
      ).map((department) => ({
        id: department.department_id,
        department_id: department.department_id,
        name: department.department_name,
        service_scope: department.service_scope || "",
        officers: formattedOfficers.filter(
          (officer) =>
            officer.department_id === department.department_id
        ).length,
      }));

      const formattedCategories = (
        categoryResponse.data.data || []
      ).map((category) => ({
        id: category.category_id,
        category_id: category.category_id,
        category: category.category,
        subcategory: category.subcategory,
        responsible_department_id:
          category.responsible_department_id,
        responsible_department:
          category.responsible_department,
        sla_days: category.sla_days,
      }));

      setOfficers(formattedOfficers);
      setDepartments(formattedDepartments);
      setCategories(formattedCategories);
    } catch (error) {
      console.error("Admin dashboard loading error:", error);

      setApiError(
        error.response?.data?.message ||
          error.message ||
          "Failed to load dashboard data."
      );
    } finally {
      setLoadingData(false);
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
          { department_id: form.department_id }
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
          "Unable to save Officer."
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
      } ${officer.name}'s account?`
    );

    if (!confirmed) return;

    try {
      setActionLoading(true);

      const response = await api.patch(
        `/admin/officers/${officer.id}/status`,
        { is_active: newStatus }
      );

      if (!response.data?.success) {
        throw new Error("Officer status update failed.");
      }

      await loadAdminData();

      showNotice(
        newStatus
          ? "Officer account activated successfully."
          : "Officer account deactivated successfully."
      );
    } catch (error) {
      console.error("Officer status error:", error);

      showNotice(
        error.response?.data?.message ||
          "Unable to update Officer status."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const filteredOfficers = officers.filter((officer) =>
    `${officer.name} ${officer.email} ${officer.department}`
      .toLowerCase()
      .includes(search.toLowerCase())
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
      .includes(categorySearch.toLowerCase())
  );

  const pageTitle = menuItems.find(
    (item) => item.id === activePage
  )?.label;

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const renderOverview = () => (
    <>
      <div className="admin-welcome">
        <div>
          <h2>Dashboard Overview</h2>
          <p>
            Monitor and manage your NagrikAI grievance redressal system.
          </p>
        </div>

        <span className="admin-workspace-badge">
          ADMIN WORKSPACE
        </span>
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
          value={officers.filter(
            (officer) => officer.status === "Active"
          ).length}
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
            <p className="admin-empty">
              No officer accounts created yet.
            </p>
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
            Human review, identity protection and manual officer
            decisions must be respected. AI must not automatically
            close sensitive grievances.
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
          <p>
            Create officer accounts and manage their department and status.
          </p>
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
                <td><strong>{officer.name}</strong></td>
                <td>{officer.email}</td>
                <td>{officer.department}</td>
                <td><Status value={officer.status} /></td>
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
          <div
            className="admin-department-card"
            key={department.department_id}
          >
            <div className="admin-dept-icon">
              <Building2 />
            </div>

            <h3>{department.name}</h3>
            <p>{department.department_id}</p>

            {department.service_scope && (
              <p>{department.service_scope}</p>
            )}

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
          <p>
            All categories retrieved from the NagrikAI backend database.
          </p>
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
            onChange={(event) =>
              setCategorySearch(event.target.value)
            }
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

  const renderSLA = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>SLA Configuration</h3>
          <p>
            Local preferences. Actual category SLA values are
            displayed in the Categories section.
          </p>
        </div>
      </div>

      <div className="admin-sla-list">
        {Object.entries(slaDays).map(([priority, days]) => (
          <div className="admin-sla-row" key={priority}>
            <div>
              <strong>{priority} Priority</strong>
              <small>Local configuration value</small>
            </div>

            <div className="admin-sla-input">
              <input
                type="number"
                min="1"
                max="365"
                value={days}
                onChange={(event) =>
                  setSlaDays((prev) => ({
                    ...prev,
                    [priority]: Math.max(
                      1,
                      Math.min(365, Number(event.target.value))
                    ),
                  }))
                }
              />
              <span>Days</span>
            </div>
          </div>
        ))}
      </div>

      <p className="admin-footnote">
        These local values do not modify backend SLA policies.
      </p>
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
          [
            "notifications",
            "System Notifications",
            "Notification preference.",
          ],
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
              className={`admin-toggle ${
                settings[key] ? "enabled" : ""
              }`}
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
            <h2>Nagrik<span>AI</span></h2>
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
              <p className="admin-empty">
                Loading admin dashboard data...
              </p>
            </section>
          ) : (
            <>
              {activePage === "overview" && renderOverview()}
              {activePage === "officers" && renderOfficers()}
              {activePage === "departments" && renderDepartments()}
              {activePage === "categories" && renderCategories()}
              {activePage === "sla" && renderSLA()}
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

  return (
    <span className={`admin-status ${type}`}>
      {value}
    </span>
  );
}
