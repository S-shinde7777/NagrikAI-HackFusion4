
import { useMemo, useState } from "react";
import {
  ShieldCheck, LayoutDashboard, ClipboardList, Copy,
  Clock3, ShieldAlert, Activity, Settings, Search,
  Filter, Eye, Bell, Menu, X, ChevronRight,
  AlertTriangle, CheckCircle2, MapPin, UserCheck,
  History, LockKeyhole, ArrowUpRight
} from "lucide-react";

import "./OfficerDashboard.css";

const CONFIDENCE_THRESHOLD = 70;

const initialGrievances = [
  {
    id: "DEMO-001",
    category: "Water Supply",
    subject: "Irregular water supply in residential area",
    location: "Sample locality, Nanded",
    department: "Water Supply Department",
    priority: "High",
    status: "Pending",
    sla: "Approaching",
    confidence: 94,
    sensitive: false,
    identityHiding: false,
    autoResolutionAllowed: true,
    aiSummary: "Citizen reports irregular water supply. The complaint requires department review and verification.",
    policyReason: "Category policy permits normal workflow, subject to citizen confirmation.",
    submissionDate: "2026-12-16"
  },
  {
    id: "DEMO-002",
    category: "Public Safety",
    subject: "Concern involving personal safety",
    location: "Location withheld",
    department: "Human Review",
    priority: "High",
    status: "Human Review",
    sla: "Within SLA",
    confidence: 88,
    sensitive: true,
    identityHiding: true,
    autoResolutionAllowed: false,
    aiSummary: "Potentially sensitive grievance. A designated human officer must review the complaint.",
    policyReason: "Sensitive and identity-hiding policy flags require human review. Automatic closure is prohibited.",
    submissionDate: "2026-12-17"
  },
  {
    id: "DEMO-003",
    category: "Road Maintenance",
    subject: "Damaged road reported near a public area",
    location: "Sample locality, Nanded",
    department: "Public Works Department",
    priority: "Medium",
    status: "Under Review",
    sla: "Overdue",
    confidence: 91,
    sensitive: false,
    identityHiding: false,
    autoResolutionAllowed: true,
    aiSummary: "Road maintenance issue. Similar historical complaints may help the officer review this case.",
    policyReason: "Normal policy workflow. SLA alert requires officer attention.",
    submissionDate: "2026-12-10"
  },
  {
    id: "DEMO-004",
    category: "Sanitation",
    subject: "Waste collection not completed",
    location: "Sample locality, Nanded",
    department: "Sanitation Department",
    priority: "Low",
    status: "Resolved",
    sla: "Completed",
    confidence: 96,
    sensitive: false,
    identityHiding: false,
    autoResolutionAllowed: true,
    aiSummary: "Routine sanitation complaint. Resolution recorded in the illustrative demo.",
    policyReason: "No sensitive policy flag in this illustrative record.",
    submissionDate: "2026-12-12"
  }
];

const duplicateGroups = [
  {
    id: "GROUP-001",
    category: "Water Supply",
    count: 3,
    location: "Sample locality, Nanded",
    reason: "Similar complaint descriptions and broad location.",
    records: ["DEMO-001", "DEMO-005", "DEMO-006"],
    recommendation: "Officer should verify whether these reports describe the same incident."
  },
  {
    id: "GROUP-002",
    category: "Road Maintenance",
    count: 2,
    location: "Sample locality, Nanded",
    reason: "Similar road damage descriptions.",
    records: ["DEMO-003", "DEMO-007"],
    recommendation: "Review both grievance records before creating a common incident group."
  }
];

const initialAuditLogs = [
  {
    id: 1,
    title: "Policy gate evaluated",
    detail: "Sensitive case retained for human review.",
    actor: "POLICY_SAFETY_AGENT",
    time: "Demo event",
    icon: ShieldCheck
  },
  {
    id: 2,
    title: "Duplicate candidates identified",
    detail: "Potentially related records suggested for officer confirmation.",
    actor: "DUPLICATE_AGENT",
    time: "Demo event",
    icon: Copy
  },
  {
    id: 3,
    title: "SLA alert generated",
    detail: "A sample grievance was marked overdue.",
    actor: "PREDICTIVE_INTELLIGENCE_AGENT",
    time: "Demo event",
    icon: Clock3
  }
];

const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "grievances", label: "Grievance Queue", icon: ClipboardList },
  { id: "duplicates", label: "Duplicate Groups", icon: Copy },
  { id: "sla", label: "SLA & Escalations", icon: Clock3 },
  { id: "policies", label: "Policy & Safety", icon: ShieldAlert },
  { id: "audit", label: "Audit Logs", icon: History }
];

// Always use the category policy flags.
// Never rely on a hard-coded category name.
function requiresHumanReview(grievance) {
  return (
    grievance.sensitive === true ||
    grievance.identityHiding === true ||
    grievance.autoResolutionAllowed === false ||
    Number(grievance.confidence) < CONFIDENCE_THRESHOLD
  );
}

function StatusBadge({ status }) {
  const className = status.toLowerCase().replace(/\s+/g, "-");

  return (
    <span className={`off-status ${className}`}>
      {status}
    </span>
  );
}

function PriorityBadge({ priority }) {
  return (
    <span className={`off-pill ${priority.toLowerCase()}`}>
      {priority}
    </span>
  );
}

function SlaBadge({ status }) {
  return (
    <span className={`off-sla ${status.toLowerCase().replace(/\s+/g, "-")}`}>
      {status}
    </span>
  );
}

export default function OfficerDashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [selectedGrievance, setSelectedGrievance] = useState(null);

  const [grievances, setGrievances] = useState(initialGrievances);
  const [auditLogs, setAuditLogs] = useState(initialAuditLogs);

  const filteredGrievances = useMemo(() => {
    return grievances.filter((item) => {
      const searchMatch = [
        item.id,
        item.category,
        item.subject,
        item.department
      ].join(" ").toLowerCase().includes(search.toLowerCase());

      const statusMatch =
        statusFilter === "All" || item.status === statusFilter;

      const priorityMatch =
        priorityFilter === "All" || item.priority === priorityFilter;

      return searchMatch && statusMatch && priorityMatch;
    });
  }, [grievances, search, statusFilter, priorityFilter]);

  const addAudit = (title, detail, actor) => {
    setAuditLogs(previous => [
      {
        id: Date.now(),
        title,
        detail,
        actor,
        time: new Date().toLocaleString(),
        icon: Activity
      },
      ...previous
    ]);
  };

  // Only a human officer can resolve a grievance in this UI.
  const changeStatus = (id, newStatus) => {
    const grievance = grievances.find(g => g.id === id);

    if (!grievance) return;

    if (newStatus === "Resolved") {
      if (grievance.status === "Resolved") return;

      if (
        requiresHumanReview(grievance) &&
        grievance.status !== "Under Review"
      ) {
        addAudit(
          "Resolution requires human review",
          `${id} must first be reviewed by a human officer.`,
          "POLICY_SAFETY_AGENT"
        );

        return;
      }
    }

    setGrievances(previous =>
      previous.map(g =>
        g.id === id
          ? {
              ...g,
              status: newStatus,
              sla: newStatus === "Resolved" ? "Completed" : g.sla
            }
          : g
      )
    );

    addAudit(
      newStatus === "Resolved"
        ? "Human officer resolved grievance"
        : "Grievance moved to human review",
      `${id} status changed to ${newStatus}.`,
      "HUMAN_OFFICER"
    );

    setSelectedGrievance(previous =>
      previous?.id === id
        ? {
            ...previous,
            status: newStatus,
            sla: newStatus === "Resolved" ? "Completed" : previous.sla
          }
        : previous
    );
  };

  const navigateTab = tab => {
    setActiveTab(tab);
    setMobileOpen(false);
    setSearch("");
    setStatusFilter("All");
    setPriorityFilter("All");
  };

  const pageTitles = {
    overview: "Dashboard Overview",
    grievances: "Grievance Management",
    duplicates: "Duplicate Detection",
    sla: "SLA & Escalation Monitoring",
    policies: "Policy & Safety Center",
    audit: "AI Audit Logs"
  };

  const openGrievance = grievance => {
    setSelectedGrievance(grievance);
  };

  const stats = [
    {
      title: "Total Grievances",
      value: grievances.length,
      description: "Illustrative records",
      icon: ClipboardList,
      color: "blue"
    },
    {
      title: "Pending Review",
      value: grievances.filter(g =>
        ["Pending", "Under Review", "Human Review"].includes(g.status)
      ).length,
      description: "Require attention",
      icon: Clock3,
      color: "orange"
    },
    {
      title: "Resolved",
      value: grievances.filter(g => g.status === "Resolved").length,
      description: "Demo status only",
      icon: CheckCircle2,
      color: "green"
    },
    {
      title: "SLA Alerts",
      value: grievances.filter(g =>
        ["Overdue", "Approaching"].includes(g.sla)
      ).length,
      description: "Need officer attention",
      icon: AlertTriangle,
      color: "red"
    }
  ];

  const renderQueue = (limit = null) => {
    const records = limit
      ? filteredGrievances.slice(0, limit)
      : filteredGrievances;

    return (
      <div className="off-card">
        <div className="off-card-heading">
          <div>
            <h3>Grievance Queue</h3>
            <p>Review and manage submitted demo records.</p>
          </div>

          {limit && (
            <button
              className="off-text-button"
              onClick={() => navigateTab("grievances")}
            >
              View all <ChevronRight size={15} />
            </button>
          )}
        </div>

        {!limit && (
          <div className="off-toolbar">
            <div className="off-search">
              <Search size={16} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search ID, category or subject..."
              />
            </div>

            <div className="off-filter">
              <Filter size={15} />
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
              >
                <option value="All">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="Under Review">Under Review</option>
                <option value="Human Review">Human Review</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <div className="off-filter">
              <select
                value={priorityFilter}
                onChange={e => setPriorityFilter(e.target.value)}
              >
                <option value="All">All priorities</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>
        )}

        <div className="off-table-wrap">
          <table className="off-table">
            <thead>
              <tr>
                <th>REFERENCE ID</th>
                <th>CATEGORY</th>
                <th>PRIORITY</th>
                <th>STATUS</th>
                <th>SLA</th>
                <th>ACTION</th>
              </tr>
            </thead>

            <tbody>
              {records.length > 0 ? (
                records.map(item => (
                  <tr key={item.id}>
                    <td className="off-id">{item.id}</td>
                    <td>{item.category}</td>
                    <td><PriorityBadge priority={item.priority} /></td>
                    <td><StatusBadge status={item.status} /></td>
                    <td><SlaBadge status={item.sla} /></td>
                    <td>
                      <button
                        className="off-icon-button"
                        title="View grievance"
                        onClick={() => openGrievance(item)}
                      >
                        <Eye size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="off-empty">
                    No matching grievances found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="off-demo-footnote">
          Illustrative frontend records. Actual backend integration is pending.
        </p>
      </div>
    );
  };

  const renderOverview = () => (
    <>
      <div className="off-stats-grid">
        {stats.map(stat => {
          const Icon = stat.icon;

          return (
            <div className="off-stat-card" key={stat.title}>
              <div className={`off-stat-icon ${stat.color}`}>
                <Icon size={21} />
              </div>
              <div>
                <p>{stat.title}</p>
                <h2>{stat.value}</h2>
                <span>{stat.description}</span>
              </div>
              <ArrowUpRight className="off-stat-arrow" size={17} />
            </div>
          );
        })}
      </div>

      <div className="off-overview-grid">
        <div>{renderQueue(4)}</div>

        <div className="off-card off-alert-card">
          <div className="off-card-heading">
            <div>
              <h3>Attention Required</h3>
              <p>Alerts from illustrative records.</p>
            </div>
            <Bell size={19} />
          </div>

          {grievances.some(g => g.sla === "Overdue") && (
            <div className="off-alert-item red-alert">
              <AlertTriangle size={19} />
              <div>
                <strong>Overdue SLA</strong>
                <p>
                  {grievances.filter(g => g.sla === "Overdue").length}
                  {" "}sample grievance(s) need attention.
                </p>
              </div>
            </div>
          )}

          {grievances.some(requiresHumanReview) && (
            <div className="off-alert-item yellow-alert">
              <ShieldAlert size={19} />
              <div>
                <strong>Human Review Required</strong>
                <p>Sensitive, identity-hiding or uncertain cases need human review.</p>
              </div>
            </div>
          )}

          <div className="off-alert-item blue-alert">
            <Copy size={19} />
            <div>
              <strong>Possible Duplicates</strong>
              <p>{duplicateGroups.length} illustrative groups await verification.</p>
            </div>
          </div>

          <button
            className="off-text-button"
            onClick={() => navigateTab("sla")}
          >
            Review alerts <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </>
  );

  const renderDuplicates = () => (
    <>
      <div className="off-policy-banner">
        <Copy size={23} />
        <div>
          <strong>Duplicate suggestions are not automatic merges.</strong>
          <p>
            Each grievance keeps its own reference number and status history.
            Officers must verify suggested incident groups.
          </p>
        </div>
      </div>

      <div className="off-duplicate-grid">
        {duplicateGroups.map(group => (
          <div className="off-card" key={group.id}>
            <div className="off-card-heading">
              <div>
                <span className="off-group-id">{group.id}</span>
                <h3>{group.category}</h3>
              </div>
              <span className="off-count">{group.count} candidate records</span>
            </div>

            <p className="off-muted">{group.reason}</p>

            <div className="off-detail-line">
              <MapPin size={15} /> {group.location}
            </div>

            <div className="off-detail-line">
              <ClipboardList size={15} /> {group.records.join(" · ")}
            </div>

            <div className="off-warning-note">
              <strong>Officer recommendation</strong>
              <p>{group.recommendation}</p>
            </div>
          </div>
        ))}
      </div>
    </>
  );

  const renderSla = () => {
    const alerts = grievances.filter(g =>
      ["Overdue", "Approaching"].includes(g.sla)
    );

    return (
      <>
        <div className="off-policy-banner">
          <Clock3 size={23} />
          <div>
            <strong>Demo SLA monitoring</strong>
            <p>
              Actual SLA must be calculated using sla_days and submission_date
              from the supplied CSV datasets. These are illustrative deadlines.
            </p>
          </div>
        </div>

        <div className="off-card">
          <div className="off-card-heading">
            <div>
              <h3>Escalation Alerts</h3>
              <p>Sample cases needing officer attention.</p>
            </div>
            <AlertTriangle size={20} />
          </div>

          <div className="off-table-wrap">
            <table className="off-table">
              <thead>
                <tr>
                  <th>REFERENCE</th>
                  <th>CATEGORY</th>
                  <th>SUBMISSION DATE</th>
                  <th>DEPARTMENT</th>
                  <th>SLA STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {alerts.length ? alerts.map(item => (
                  <tr key={item.id}>
                    <td className="off-id">{item.id}</td>
                    <td>{item.category}</td>
                    <td>{item.submissionDate}</td>
                    <td>{item.department}</td>
                    <td><SlaBadge status={item.sla} /></td>
                    <td>
                      <button
                        className="off-icon-button"
                        onClick={() => openGrievance(item)}
                      >
                        <Eye size={15} />
                      </button>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="6" className="off-empty">
                      No active SLA alerts.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  };

  const renderPolicies = () => (
    <>
      <div className="off-policy-banner">
        <LockKeyhole size={23} />
        <div>
          <strong>Safety-first grievance processing</strong>
          <p>
            Category Master CSV is the source of truth.
            Always read Sensitive, Identity-Hiding and Auto-Resolution-Allowed flags.
          </p>
        </div>
      </div>

      <div className="off-card">
        <div className="off-card-heading">
          <div>
            <h3>Policy Rules</h3>
            <p>Mandatory safety checks.</p>
          </div>
          <ShieldCheck size={20} />
        </div>

        {[
          ["Sensitive grievance handling", "Sensitive cases must always remain in human review."],
          ["Identity-hiding protection", "Identity-hiding flags must be respected."],
          ["No AI automatic closure", "AI must never auto-close sensitive grievances."],
          ["No automatic rejection", "AI cannot automatically reject a grievance or determine legal liability."],
          ["Duplicate preservation", "Never silently merge records. Preserve individual grievance IDs."],
          ["Human oversight", "Sensitive, uncertain and low-confidence cases need human review."]
        ].map(([title, description]) => (
          <div className="off-policy-row" key={title}>
            <div>
              <strong>{title}</strong>
              <p>{description}</p>
            </div>
            <div className="off-policy-flags">
              <span className="flag-active">
                <ShieldCheck size={11} /> Mandatory
              </span>
            </div>
          </div>
        ))}
      </div>
    </>
  );

  const renderAudit = () => (
    <div className="off-card">
      <div className="off-card-heading">
        <div>
          <h3>Activity & Audit History</h3>
          <p>Actions performed in this frontend demo session.</p>
        </div>
        <Activity size={20} />
      </div>

      {auditLogs.map(log => {
        const Icon = log.icon;

        return (
          <div className="off-audit-row" key={log.id}>
            <div className="off-audit-icon">
              <Icon size={18} />
            </div>
            <div>
              <strong>{log.title}</strong>
              <p>{log.detail}</p>
              <span>{log.actor} · {log.time}</span>
            </div>
          </div>
        );
      })}

      <p className="off-demo-footnote">
        Local UI audit events only. Persistent backend audit logging
        and Langfuse/LangSmith traces are not connected yet.
      </p>
    </div>
  );

  return (
    <div className="officer-app">

      {mobileOpen && (
        <div
          className="off-mobile-overlay"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`off-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="off-brand">
          <div className="off-brand-icon">
            <ShieldCheck size={25} />
          </div>
          <div>
            <strong>NagrikAI</strong>
            <small>OFFICER PORTAL</small>
          </div>
          <button
            className="off-close-menu"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="off-nav-label">WORKSPACE</div>

        <nav className="off-nav">
          {navigation.map(item => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                className={activeTab === item.id ? "active" : ""}
                onClick={() => navigateTab(item.id)}
              >
                <Icon size={17} />
                {item.label}

                {item.id === "grievances" && (
                  <span className="off-nav-count">{grievances.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="off-nav-label">SYSTEM</div>

        <nav className="off-nav">
          <button onClick={() => navigateTab("policies")}>
            <Settings size={17} /> System Policies
          </button>
        </nav>

        <div className="off-sidebar-bottom">
          <div className="off-demo-profile">
            <div className="off-profile-avatar">
              <UserCheck size={19} />
            </div>
            <div>
              <strong>Demo Officer</strong>
              <small>Administrative View</small>
            </div>
          </div>

          <div className="off-sidebar-note">
            <ShieldCheck size={14} />
            Synthetic demonstration data
          </div>
        </div>
      </aside>

      <main className="off-main">
        <header className="off-topbar">
          <div className="off-breadcrumb">
            <button
              className="off-menu-button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={21} />
            </button>
            <span>Portal</span>
            <ChevronRight size={14} />
            <strong>{pageTitles[activeTab]}</strong>
          </div>

          <div className="off-topbar-right">
            <div className="off-live-label">
              <span /> DEMO ENVIRONMENT
            </div>
            <div className="off-top-avatar">DO</div>
          </div>
        </header>

        <div className="off-content">
          <div className="off-page-heading">
            <div>
              <h1>{pageTitles[activeTab]}</h1>
              <p>
                Monitor grievances, review AI recommendations and ensure
                policy-compliant human oversight.
              </p>
            </div>
            <span className="off-demo-badge">
              HACKFUSION 4.0 · DEMO
            </span>
          </div>

          {activeTab === "overview" && renderOverview()}
          {activeTab === "grievances" && renderQueue()}
          {activeTab === "duplicates" && renderDuplicates()}
          {activeTab === "sla" && renderSla()}
          {activeTab === "policies" && renderPolicies()}
          {activeTab === "audit" && renderAudit()}
        </div>
      </main>

      {/* GRIEVANCE DETAILS MODAL */}

      {selectedGrievance && (
        <div
          className="off-modal-backdrop"
          onClick={() => setSelectedGrievance(null)}
        >
          <div
            className="off-detail-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="off-modal-header">
              <div>
                <span>GRIEVANCE DETAILS</span>
                <h2>{selectedGrievance.id}</h2>
              </div>

              <button
                onClick={() => setSelectedGrievance(null)}
                aria-label="Close details"
              >
                <X size={19} />
              </button>
            </div>

            <h3>{selectedGrievance.subject}</h3>

            <p className="off-modal-summary">
              {selectedGrievance.aiSummary}
            </p>

            <div className="off-modal-fields">
              <div>
                <label>Category</label>
                <strong>{selectedGrievance.category}</strong>
              </div>

              <div>
                <label>Priority</label>
                <PriorityBadge priority={selectedGrievance.priority} />
              </div>

              <div>
                <label>Status</label>
                <StatusBadge status={selectedGrievance.status} />
              </div>

              <div>
                <label>SLA Status</label>
                <SlaBadge status={selectedGrievance.sla} />
              </div>

              <div>
                <label>Department</label>
                <strong>{selectedGrievance.department}</strong>
              </div>

              <div>
                <label>Submission Date</label>
                <strong>{selectedGrievance.submissionDate}</strong>
              </div>

              <div>
                <label>Location</label>
                <strong>{selectedGrievance.location}</strong>
              </div>

              <div>
                <label>AI Confidence (demo)</label>
                <strong>{selectedGrievance.confidence}%</strong>
              </div>
            </div>

            <div className="off-modal-policy">
              <ShieldAlert size={19} />
              <div>
                <strong>Policy Gate Decision</strong>
                <p>{selectedGrievance.policyReason}</p>
              </div>
            </div>

            <div className="off-modal-policy-flags">
              <span>
                Sensitive: {selectedGrievance.sensitive ? "Yes" : "No"}
              </span>
              <span>
                Identity Hiding: {selectedGrievance.identityHiding ? "Yes" : "No"}
              </span>
            </div>

            {requiresHumanReview(selectedGrievance) && (
              <div className="off-warning-note">
                <strong>
                  <LockKeyhole size={14} /> Human Review Required
                </strong>
                <p>
                  AI automatic closure is prohibited for this record.
                  A designated human officer must review it.
                </p>
              </div>
            )}

            <label className="off-action-label">
              Human Officer Status Action
            </label>

            <div className="off-modal-actions">
              <button
                disabled={
                  selectedGrievance.status === "Under Review" ||
                  selectedGrievance.status === "Resolved"
                }
                onClick={() =>
                  changeStatus(selectedGrievance.id, "Under Review")
                }
              >
                <Eye size={15} /> Mark Under Review
              </button>

              <button
                disabled={
                  selectedGrievance.status === "Resolved" ||
                  (
                    requiresHumanReview(selectedGrievance) &&
                    selectedGrievance.status !== "Under Review"
                  )
                }
                onClick={() =>
                  changeStatus(selectedGrievance.id, "Resolved")
                }
              >
                <CheckCircle2 size={15} /> Resolve
              </button>
            </div>

            <p className="off-demo-footnote">
              Demo interface only · Changes are currently stored in frontend state.
              Backend persistence is pending.
            </p>
          </div>gds 
        </div>
      )}

    </div>
  );
}
