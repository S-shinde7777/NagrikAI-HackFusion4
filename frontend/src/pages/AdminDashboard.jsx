
import { useState } from "react";
import {
  LayoutDashboard, Users, Building2, Tags, Clock3,
  Settings, ShieldCheck, Bell, Search, Plus, Menu,
  X, UserRound, TrendingUp, FileText, CheckCircle2,
  MoreVertical, Power, Pencil, Trash2, LogOut
} from "lucide-react";
import "./AdminDashboard.css";

const initialOfficers = [
  { id: 1, name: "Rahul Patil", email: "rahul@nagri kai.demo".replace(" ", ""), department: "Water Supply", status: "Active" },
  { id: 2, name: "Priya Sharma", email: "priya@nagri kai.demo".replace(" ", ""), department: "Public Safety", status: "Active" },
  { id: 3, name: "Amit Deshmukh", email: "amit@nagri kai.demo".replace(" ", ""), department: "Road Maintenance", status: "Inactive" }
];

const initialDepartments = [
  { id: 1, name: "Water Supply", head: "Rahul Patil", officers: 5 },
  { id: 2, name: "Public Safety", head: "Priya Sharma", officers: 4 },
  { id: 3, name: "Road Maintenance", head: "Amit Deshmukh", officers: 3 },
  { id: 4, name: "Sanitation", head: "Sneha Kulkarni", officers: 4 }
];

const initialCategories = [
  { id: 1, name: "Water Supply", department: "Water Supply", priority: "High" },
  { id: 2, name: "Public Safety", department: "Public Safety", priority: "High" },
  { id: 3, name: "Road Maintenance", department: "Road Maintenance", priority: "Medium" },
  { id: 4, name: "Sanitation", department: "Sanitation", priority: "Low" }
];

const menuItems = [
  { id: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { id: "officers", label: "Officer Management", icon: Users },
  { id: "departments", label: "Departments", icon: Building2 },
  { id: "categories", label: "Categories", icon: Tags },
  { id: "sla", label: "SLA Configuration", icon: Clock3 },
  { id: "settings", label: "System Settings", icon: Settings }
];

export default function AdminDashboard() {
  const [activePage, setActivePage] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [officers, setOfficers] = useState(initialOfficers);
  const [departments] = useState(initialDepartments);
  const [categories, setCategories] = useState(initialCategories);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    department: "Water Supply"
  });

  const [slaDays, setSlaDays] = useState({
    High: 2,
    Medium: 5,
    Low: 7
  });

  const [settings, setSettings] = useState({
    notifications: true,
    duplicateDetection: true,
    humanReview: true,
    maintenanceMode: false
  });

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  };

  const openAddForm = () => {
    setEditingId(null);
    setForm({ name: "", email: "", department: "Water Supply" });
    setShowForm(true);
  };

  const saveOfficer = (e) => {
    e.preventDefault();

    if (!form.name.trim() || !form.email.trim()) {
      showNotice("Please fill all required fields.");
      return;
    }

    if (editingId) {
      setOfficers(prev =>
        prev.map(o => o.id === editingId ? { ...o, ...form } : o)
      );
      showNotice("Officer updated successfully.");
    } else {
      setOfficers(prev => [
        ...prev,
        { ...form, id: Date.now(), status: "Active" }
      ]);
      showNotice("New officer added successfully.");
    }

    setShowForm(false);
    setEditingId(null);
  };

  const editOfficer = (officer) => {
    setEditingId(officer.id);
    setForm({
      name: officer.name,
      email: officer.email,
      department: officer.department
    });
    setShowForm(true);
  };

  const toggleOfficer = (id) => {
    setOfficers(prev =>
      prev.map(o =>
        o.id === id
          ? { ...o, status: o.status === "Active" ? "Inactive" : "Active" }
          : o
      )
    );
    showNotice("Officer status updated.");
  };

  const deleteOfficer = (id) => {
    if (!window.confirm("Are you sure you want to delete this demo officer?")) return;
    setOfficers(prev => prev.filter(o => o.id !== id));
    showNotice("Demo officer removed.");
  };

  const addCategory = () => {
    const name = window.prompt("Enter new complaint category:");
    if (!name?.trim()) return;

    setCategories(prev => [
      ...prev,
      {
        id: Date.now(),
        name: name.trim(),
        department: "Unassigned",
        priority: "Medium"
      }
    ]);
    showNotice("Category added successfully.");
  };

  const removeCategory = (id) => {
    if (!window.confirm("Delete this demo category?")) return;
    setCategories(prev => prev.filter(c => c.id !== id));
    showNotice("Category removed.");
  };

  const filteredOfficers = officers.filter(o =>
    `${o.name} ${o.email} ${o.department}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const pageTitle = menuItems.find(m => m.id === activePage)?.label;

  const renderOverview = () => (
    <>
      <div className="admin-welcome">
        <div>
          <h2>Dashboard Overview</h2>
          <p>Monitor and manage your NagrikAI grievance redressal system.</p>
        </div>
        <span className="admin-demo-badge">HACKFUSION 4.0 · DEMO</span>
      </div>

      <div className="admin-stats">
        <Stat icon={Users} title="Total Officers" value={officers.length} color="blue" />
        <Stat icon={Building2} title="Departments" value={departments.length} color="purple" />
        <Stat icon={Tags} title="Categories" value={categories.length} color="orange" />
        <Stat icon={CheckCircle2} title="Active Officers" value={officers.filter(o => o.status === "Active").length} color="green" />
      </div>

      <div className="admin-overview-grid">
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h3>Officer Overview</h3>
              <p>Current officer accounts</p>
            </div>
            <button className="admin-text-btn" onClick={() => setActivePage("officers")}>
              View all →
            </button>
          </div>

          {officers.slice(0, 4).map(o => (
            <div className="admin-overview-officer" key={o.id}>
              <div className="admin-avatar">{o.name.charAt(0)}</div>
              <div className="admin-officer-info">
                <strong>{o.name}</strong>
                <small>{o.department}</small>
              </div>
              <Status value={o.status} />
            </div>
          ))}
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h3>Department Overview</h3>
              <p>Registered departments</p>
            </div>
          </div>
          {departments.map(d => (
            <div className="admin-department-row" key={d.id}>
              <div>
                <strong>{d.name}</strong>
                <small>{d.head}</small>
              </div>
              <span>{d.officers} Officers</span>
            </div>
          ))}
        </section>
      </div>

      <section className="admin-panel admin-note">
        <ShieldCheck size={24} />
        <div>
          <strong>Safety and governance</strong>
          <p>Human review, identity protection and manual officer decisions must be respected. AI must not automatically close sensitive grievances.</p>
        </div>
      </section>
    </>
  );

  const renderOfficers = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading admin-management-heading">
        <div>
          <h3>Officer Management</h3>
          <p>Add, edit and manage officer accounts.</p>
        </div>
        <button className="admin-primary-btn" onClick={openAddForm}>
          <Plus size={17} /> Add Officer
        </button>
      </div>

      <div className="admin-toolbar">
        <div className="admin-search">
          <Search size={18} />
          <input
            placeholder="Search officer, email or department..."
            value={search}
            onChange={e => setSearch(e.target.value)}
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
            {filteredOfficers.map(o => (
              <tr key={o.id}>
                <td><strong>{o.name}</strong></td>
                <td>{o.email}</td>
                <td>{o.department}</td>
                <td><Status value={o.status} /></td>
                <td>
                  <div className="admin-row-actions">
                    <button title="Edit" onClick={() => editOfficer(o)}><Pencil size={16} /></button>
                    <button title="Activate / Deactivate" onClick={() => toggleOfficer(o.id)}><Power size={16} /></button>
                    <button title="Delete demo record" onClick={() => deleteOfficer(o.id)}><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {filteredOfficers.length === 0 && (
              <tr><td colSpan="5" className="admin-empty">No officers found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="admin-footnote">Demo data only. Changes are not saved to a backend.</p>
    </section>
  );

  const renderDepartments = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Department Management</h3>
          <p>Overview of government departments.</p>
        </div>
      </div>
      <div className="admin-card-grid">
        {departments.map(d => (
          <div className="admin-department-card" key={d.id}>
            <div className="admin-dept-icon"><Building2 /></div>
            <h3>{d.name}</h3>
            <p>Department Head: {d.head}</p>
            <strong>{d.officers} Officers</strong>
          </div>
        ))}
      </div>
      <p className="admin-footnote">Department records are illustrative. Backend editing will be added during integration.</p>
    </section>
  );

  const renderCategories = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading admin-management-heading">
        <div>
          <h3>Complaint Categories</h3>
          <p>Manage categories and their default priority.</p>
        </div>
        <button className="admin-primary-btn" onClick={addCategory}>
          <Plus size={17} /> Add Category
        </button>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>CATEGORY</th><th>DEPARTMENT</th><th>DEFAULT PRIORITY</th><th>ACTION</th></tr>
          </thead>
          <tbody>
            {categories.map(c => (
              <tr key={c.id}>
                <td><strong>{c.name}</strong></td>
                <td>{c.department}</td>
                <td><Status value={c.priority} /></td>
                <td>
                  <button className="admin-icon-btn" onClick={() => removeCategory(c.id)} title="Delete demo category">
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="admin-footnote">Category Master CSV remains the source of truth until backend integration.</p>
    </section>
  );

  const renderSLA = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>SLA Configuration</h3>
          <p>Set illustrative response deadlines for complaint priorities.</p>
        </div>
      </div>
      <div className="admin-sla-list">
        {Object.entries(slaDays).map(([priority, days]) => (
          <div className="admin-sla-row" key={priority}>
            <div>
              <strong>{priority} Priority</strong>
              <small>Maximum response time</small>
            </div>
            <div className="admin-sla-input">
              <input
                type="number"
                min="1"
                max="365"
                value={days}
                onChange={e => setSlaDays(prev => ({
                  ...prev,
                  [priority]: Math.max(1, Math.min(365, Number(e.target.value)))
                }))}
              />
              <span>Days</span>
            </div>
          </div>
        ))}
      </div>
      <button className="admin-primary-btn" onClick={() => showNotice("Demo SLA configuration updated.")}>
        Save SLA Configuration
      </button>
      <p className="admin-footnote">These settings currently apply only to this frontend demo session.</p>
    </section>
  );

  const renderSettings = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>System Settings</h3>
          <p>Manage demonstration system preferences.</p>
        </div>
      </div>
      <div className="admin-settings-list">
        {[
          ["notifications", "System Notifications", "Enable system notification preferences."],
          ["duplicateDetection", "Duplicate Detection", "Enable similar complaint identification."],
          ["humanReview", "Mandatory Human Review", "Keep sensitive complaints under human review."],
          ["maintenanceMode", "Maintenance Mode", "Show maintenance state in the demo."]
        ].map(([key, title, description]) => (
          <div className="admin-setting-row" key={key}>
            <div>
              <strong>{title}</strong>
              <small>{description}</small>
            </div>
            <button
              className={`admin-toggle ${settings[key] ? "enabled" : ""}`}
              onClick={() => setSettings(prev => ({ ...prev, [key]: !prev[key] }))}
              aria-label={`Toggle ${title}`}
              aria-pressed={settings[key]}
            >
              <span />
            </button>
          </div>
        ))}
      </div>
      <p className="admin-footnote">Settings are local demo preferences, not production security controls.</p>
    </section>
  );

  return (
    <div className="admin-layout">
      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="admin-brand">
          <div className="admin-brand-icon"><ShieldCheck size={27} /></div>
          <div>
            <h2>Nagrik<span>AI</span></h2>
            <small>ADMIN PORTAL</small>
          </div>
          <button className="admin-mobile-close" onClick={() => setSidebarOpen(false)}><X /></button>
        </div>

        <div className="admin-menu-label">ADMIN WORKSPACE</div>
        <nav className="admin-nav">
          {menuItems.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`admin-nav-item ${activePage === item.id ? "active" : ""}`}
                onClick={() => {
                  setActivePage(item.id);
                  setSidebarOpen(false);
                  setSearch("");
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
            <div className="admin-avatar admin-profile-avatar">A</div>
            <div><strong>System Admin</strong><small>Administrator</small></div>
          </div>
          <div className="admin-demo-label"><ShieldCheck size={15} /> Synthetic demo data</div>
          <button className="admin-back-home" onClick={() => window.location.href = "/"}>
            <LogOut size={16} /> Back to Home
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="admin-sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb">
            <button className="admin-mobile-menu" onClick={() => setSidebarOpen(true)}><Menu /></button>
            <span>Portal</span><span>›</span><strong>{pageTitle}</strong>
          </div>
          <div className="admin-topbar-right">
            <span className="admin-environment"><i /> DEMO ENVIRONMENT</span>
            <button className="admin-notification" onClick={() => showNotice("No new notifications.")}>
              <Bell size={19} />
            </button>
            <div className="admin-top-avatar">AD</div>
          </div>
        </header>

        <div className="admin-content">
          {activePage === "overview" && renderOverview()}
          {activePage === "officers" && renderOfficers()}
          {activePage === "departments" && renderDepartments()}
          {activePage === "categories" && renderCategories()}
          {activePage === "sla" && renderSLA()}
          {activePage === "settings" && renderSettings()}
        </div>
      </main>

      {showForm && (
        <div className="admin-modal-backdrop" onClick={() => setShowForm(false)}>
          <form className="admin-modal" onSubmit={saveOfficer} onClick={e => e.stopPropagation()}>
            <div className="admin-modal-heading">
              <div>
                <h3>{editingId ? "Edit Officer" : "Add New Officer"}</h3>
                <p>Enter officer information below.</p>
              </div>
              <button type="button" onClick={() => setShowForm(false)}><X /></button>
            </div>
            <label>Full Name</label>
            <input required value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Enter full name" />
            <label>Email Address</label>
            <input required type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} placeholder="Enter email address" />
            <label>Department</label>
            <select value={form.department} onChange={e => setForm({...form, department: e.target.value})}>
              {departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
            </select>
            <div className="admin-modal-actions">
              <button type="button" className="admin-cancel-btn" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="admin-primary-btn">{editingId ? "Update Officer" : "Add Officer"}</button>
            </div>
            <p className="admin-footnote">Demo account only. No login credentials are created.</p>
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
      <div className={`admin-stat-icon ${color}`}><Icon size={23} /></div>
      <div><span>{title}</span><strong>{value}</strong><small>Illustrative records</small></div>
      <TrendingUp className="admin-stat-trend" size={18} />
    </div>
  );
}

function Status({ value }) {
  const type = value.toLowerCase().replace(" ", "-");
  return <span className={`admin-status ${type}`}>{value}</span>;
}
