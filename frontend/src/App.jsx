import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import OfficerDashboard from "./pages/OfficerDashboard";
import { useLocation } from "react-router-dom";
import CitizenChat from "./pages/CitizenChat";
import { useEffect, useState } from "react";
import TrackComplaint from "./pages/TrackComplaint";
import TraceViewer from "./pages/TraceViewer";
import ProtectedRoute from "./context/ProtectedRoute";
import api from "./services/api";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useNavigate,
} from "react-router-dom";
import {
  ShieldCheck,
  MessageSquareText,
  Activity,
  ArrowRight,
  Menu,
  X,
  Globe,
  Bot,
  Clock3,
  Users,
  FileCheck2,
  BrainCircuit,
  Search,
} from "lucide-react";
import "./App.css";

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <nav className="navbar">
      <Link to="/" className="brand">
        <div className="brand-icon">
          <ShieldCheck size={25} />
        </div>
        <div>
          <h2>
            Nagrik<span>AI</span>
          </h2>
          <small>INTELLIGENT GRIEVANCE SYSTEM</small>
        </div>
      </Link>

      <button
        className="mobile-menu"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle navigation"
      >
        {menuOpen ? <X /> : <Menu />}
      </button>

      <div className={`nav-links ${menuOpen ? "show-menu" : ""}`}>
        <a href="/#features" onClick={() => setMenuOpen(false)}>
          Features
        </a>
        <a href="/#how-it-works" onClick={() => setMenuOpen(false)}>
          How it works
        </a>
        <Link to="/track" onClick={() => setMenuOpen(false)}>
          Track Complaint
        </Link>
        <Link to="/trace" onClick={() => setMenuOpen(false)}>
          AI Trace
        </Link>
        <Link to="/officer" onClick={() => setMenuOpen(false)}>
          Officer Portal
        </Link>
      </div>

      <div className="nav-actions">
        <Link
          to="/login"
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: "#102c47",
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid #d5e2e0",
          }}
        >
          Login
        </Link>
        <Link to="/complaint" className="nav-cta">
          Register Complaint <ArrowRight size={16} />
        </Link>
      </div>
    </nav>
  );
}

function Home() {
  const navigate = useNavigate();

  const [dashboardData, setDashboardData] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const loadPublicDashboard = async () => {
      try {
        setDashboardLoading(true);
        setDashboardError("");

        const response = await api.get("/public/dashboard");

        if (!response.data?.success) {
          throw new Error("Unable to load public dashboard.");
        }

        if (isMounted) {
          setDashboardData(response.data.data);
        }
      } catch (error) {
        console.error("Public dashboard loading error:", error);

        if (isMounted) {
          setDashboardError(
            error.response?.data?.message ||
              "Live statistics are currently unavailable.",
          );
        }
      } finally {
        if (isMounted) {
          setDashboardLoading(false);
        }
      }
    };

    loadPublicDashboard();

    return () => {
      isMounted = false;
    };
  }, []);

  const features = [
    {
      icon: <MessageSquareText />,
      title: "Multilingual Assistance",
      text: "Submit grievances in Marathi, Hindi or English through a simple conversational interface.",
    },
    {
      icon: <BrainCircuit />,
      title: "Agentic AI Processing",
      text: "AI agents help understand, classify and route grievances with policy-aware decisions.",
    },
    {
      icon: <ShieldCheck />,
      title: "Human Review & Safety",
      text: "Sensitive and uncertain complaints are kept for human review, never automatically closed.",
    },
    {
      icon: <Search />,
      title: "Similar Case Detection",
      text: "Find related historical complaints to support decisions without overriding policy.",
    },
    {
      icon: <Clock3 />,
      title: "SLA Monitoring",
      text: "Monitor demo deadlines and highlight complaints that need attention or escalation.",
    },
    {
      icon: <Activity />,
      title: "Transparent AI Actions",
      text: "View action history, policy outcomes and agent activity through audit and trace views.",
    },
  ];

  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow">
            <span className="live-dot"></span>
            HACKFUSION 4.0 · AI INNOVATION
          </div>

          <h1>
            Your Voice Matters.
            <br />
            <span>AI Makes It Heard.</span>
          </h1>

          <p className="hero-description">
            An intelligent grievance redressal platform that helps citizens
            raise concerns, connects complaints to the right departments, and
            keeps every action transparent.
          </p>

          <div className="hero-buttons">
            <button
              className="primary-btn"
              onClick={() => navigate("/complaint")}
            >
              Register a Complaint <ArrowRight size={18} />
            </button>

            <button
              className="secondary-btn"
              onClick={() => navigate("/track")}
            >
              Track Complaint
            </button>
          </div>

          <div className="hero-trust">
            <div>
              <ShieldCheck size={17} /> Policy-aware processing
            </div>
            <div>
              <Users size={17} /> Human oversight
            </div>
            <div>
              <Globe size={17} /> Multilingual access
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <div className="visual-glow"></div>
          <div className="ai-card">
            <div className="ai-card-header">
              <div className="ai-avatar">
                <Bot size={25} />
              </div>
              <div>
                <strong>NagrikAI Assistant</strong>
                <small>
                  <span className="live-dot"></span> Ready to assist
                </small>
              </div>
              <span className="secure-icon">
                <ShieldCheck />
              </span>
            </div>

            <div className="chat-date">YOUR DIGITAL GRIEVANCE ASSISTANT</div>

            <div className="chat-message ai-message">
              Namaste! How can I help you today?
              <small>AI Assistant</small>
            </div>

            <div className="chat-message user-message">
              I want to report a water supply issue.
            </div>

            <div className="analysis-card">
              <div className="analysis-heading">
                <BrainCircuit size={18} />
                AI understanding
              </div>
              <div className="analysis-row">
                <span>Category</span>
                <strong>Water Supply</strong>
              </div>
              <div className="analysis-row">
                <span>Processing</span>
                <strong className="green-text">Policy check</strong>
              </div>
              <div className="analysis-row">
                <span>Next step</span>
                <strong>Citizen confirmation</strong>
              </div>
            </div>

            <div className="demo-note">
              <ShieldCheck size={15} />
              Illustrative interface preview · Not a real complaint
            </div>
          </div>
          <div className="floating-badge badge-one">
            <ShieldCheck size={18} /> Safety first
          </div>
          <div className="floating-badge badge-two">
            <Activity size={18} /> Transparent AI
          </div>
        </div>
      </section>

      <section className="stats-strip">
        <div>
          <strong>
            {dashboardLoading
              ? "..."
              : dashboardError
                ? "—"
                : (dashboardData?.overview?.total_grievances ?? 0)}
          </strong>
          <span>Total Grievances</span>
        </div>

        <div>
          <strong>
            {dashboardLoading
              ? "..."
              : dashboardError
                ? "—"
                : (dashboardData?.overview?.pending_grievances ?? 0)}
          </strong>
          <span>Pending Grievances</span>
        </div>

        <div>
          <strong>
            {dashboardLoading
              ? "..."
              : dashboardError
                ? "—"
                : (dashboardData?.overview?.resolved_grievances ?? 0)}
          </strong>
          <span>Resolved Grievances</span>
        </div>

        <div>
          <strong>
            {dashboardLoading
              ? "..."
              : dashboardError
                ? "—"
                : `${dashboardData?.overview?.resolution_rate_percent ?? 0}%`}
          </strong>
          <span>Resolution Rate</span>
        </div>
      </section>

      {dashboardError && (
        <p className="dashboard-error" role="status">
          {dashboardError}
        </p>
      )}

      <section className="features-section" id="features">
        <div className="section-heading">
          <span className="section-label">OUR CAPABILITIES</span>
          <h2>
            Grievance redressal, <span>reimagined.</span>
          </h2>
          <p>
            Technology that makes the complaint journey simpler, safer and more
            transparent.
          </p>
        </div>

        <div className="features-grid">
          {features.map((feature, index) => (
            <article className="feature-card" key={index}>
              <div className="feature-icon">{feature.icon}</div>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
              <ArrowRight className="feature-arrow" size={18} />
            </article>
          ))}
        </div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="section-heading">
          <span className="section-label">SIMPLE PROCESS</span>
          <h2>
            From complaint to <span>resolution.</span>
          </h2>
          <p>A transparent journey with AI assistance and human oversight.</p>
        </div>

        <div className="steps-grid">
          {[
            [
              "01",
              "Share your concern",
              "Describe your grievance using text or voice.",
            ],
            [
              "02",
              "AI understands",
              "AI prepares a structured draft and checks applicable policies.",
            ],
            [
              "03",
              "Review & confirm",
              "Verify your complaint before it is submitted.",
            ],
            [
              "04",
              "Track progress",
              "Follow status updates and department actions.",
            ],
          ].map((step) => (
            <div className="step-card" key={step[0]}>
              <span>{step[0]}</span>
              <h3>{step[1]}</h3>
              <p>{step[2]}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bottom-cta">
        <div>
          <span className="section-label">WE ARE HERE TO HELP</span>
          <h2>Every concern deserves to be heard.</h2>
          <p>Start your grievance journey with NagrikAI.</p>
        </div>
        <button className="primary-btn" onClick={() => navigate("/complaint")}>
          Get Started <ArrowRight size={18} />
        </button>
      </section>

      <footer className="footer">
        <Link to="/" className="brand footer-brand">
          <div className="brand-icon">
            <ShieldCheck size={23} />
          </div>
          <div>
            <h2>
              Nagrik<span>AI</span>
            </h2>
            <small>INTELLIGENT GRIEVANCE SYSTEM</small>
          </div>
        </Link>
        <p>© 2026 NagrikAI · HackFusion 4.0 Prototype</p>
        <span>Synthetic demonstration data only.</span>
      </footer>
    </>
  );
}

function Placeholder({ title, description }) {
  return (
    <main className="placeholder-page">
      <div className="placeholder-icon">
        <FileCheck2 size={32} />
      </div>
      <span className="section-label">NAGRIKAI PORTAL</span>
      <h1>{title}</h1>
      <p>{description}</p>
      <Link to="/" className="primary-btn">
        Back to Home <ArrowRight size={18} />
      </Link>
      <small>
        This page will be implemented in the next development phase.
      </small>
    </main>
  );
}

function AppLayout() {
  const location = useLocation();

  return (
    <>
      {!["/officer", "/admin", "/login"].includes(location.pathname) && (
        <Navbar />
      )}

      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/complaint" element={<CitizenChat />} />
        <Route path="/login" element={<Login />} />
        <Route path="/track" element={<TrackComplaint />} />
        <Route path="/trace" element={<TraceViewer />} />
        <Route path="/trace/:traceId" element={<TraceViewer />} />

        <Route element={<ProtectedRoute allowedRole="ADMIN" />}>
          <Route path="/admin" element={<AdminDashboard />} />
        </Route>

        <Route element={<ProtectedRoute allowedRole="OFFICER" />}>
          <Route path="/officer" element={<OfficerDashboard />} />
        </Route>

        <Route
          path="*"
          element={
            <Placeholder
              title="Page not found"
              description="The page you are looking for does not exist."
            />
          }
        />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
