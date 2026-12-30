import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ShieldCheck,
  UserRound,
  Users,
  UserCog,
  Eye,
  EyeOff,
  ArrowRight,
  LockKeyhole,
  Mail,
  Smartphone,
  ArrowLeft
} from "lucide-react";
import "./Login.css";

const roles = [
  { id: "citizen", name: "Citizen", icon: Users },
  { id: "officer", name: "Officer", icon: UserRound },
  { id: "admin", name: "Admin", icon: UserCog }
];

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [role, setRole] = useState("citizen");
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");

    if (role === "citizen") {
      setMessage(
        "Citizen login is not available yet. You can submit a grievance directly without logging in."
      );
      return;
    }

    try {
      setIsSubmitting(true);

      const authenticatedUser = await login(
        email.trim(),
        password
      );

      const selectedRole = role.toUpperCase();

      if (authenticatedUser.role !== selectedRole) {
        setMessage(
          `This account belongs to the ${authenticatedUser.role.toLowerCase()} role. Please select the correct account type.`
        );

        return;
      }

      navigate(
        authenticatedUser.role === "ADMIN" ? "/admin" : "/officer",
        { replace: true }
      );
    } catch (error) {
      setMessage(
        error.response?.data?.message ||
        error.response?.data?.errors?.[0]?.msg ||
        error.message ||
        "Login failed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedRole = roles.find((item) => item.id === role);

  return (
    <div className="login-page">
      <div className="login-left">
        <Link to="/" className="login-back">
          <ArrowLeft size={17} /> Back to Home
        </Link>

        <div className="login-brand">
          <div className="login-brand-icon">
            <ShieldCheck size={34} />
          </div>
          <div>
            <h2>Nagrik<span>AI</span></h2>
            <p>INTELLIGENT GRIEVANCE SYSTEM</p>
          </div>
        </div>

        <div className="login-left-content">
          <span className="login-eyebrow">
            DIGITAL GOVERNANCE · CITIZEN SERVICES
          </span>

          <h1>
            Your Voice.
            <br />
            Your Rights.
            <br />
            <span>Your NagrikAI.</span>
          </h1>

          <p>
            A smarter way to raise concerns, connect with
            the right departments and make every voice count.
          </p>

          <div className="login-trust-list">
            <div><ShieldCheck /> Secure & Transparent Platform</div>
            <div><Users /> Citizen-Centric Governance</div>
            <div><LockKeyhole /> Human Oversight & Accountability</div>
          </div>
        </div>

        <div className="login-left-footer">
          © 2026 NagrikAI · Civic Grievance System
        </div>
      </div>

      <div className="login-right">
        <div className="login-form-container">
          <div className="login-mobile-brand">
            <ShieldCheck size={27} />
            <strong>Nagrik<span>AI</span></strong>
          </div>

          <div className="login-heading">
            <span>WELCOME TO NAGRIKAI</span>
            <h2>Sign in to your account</h2>
            <p>Select your account type to continue.</p>
          </div>

          <div className="role-selector">
            {roles.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  type="button"
                  key={item.id}
                  className={`role-option ${
                    role === item.id ? "selected" : ""
                  }`}
                  onClick={() => {
                    setRole(item.id);
                    setMessage("");
                    setEmail("");
                    setPassword("");
                  }}
                >
                  <Icon size={19} />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit}>
            <div className="login-selected-role">
              <div className="selected-role-icon">
                <selectedRole.icon size={21} />
              </div>
              <div>
                <strong>{selectedRole.name} Login</strong>
                <small>
                  {role === "citizen"
                    ? "Citizen grievance submission is open access"
                    : role === "officer"
                    ? "Access your officer workspace"
                    : "Access administration portal"}
                </small>
              </div>
            </div>

            <label>
              {role === "citizen" ? "Email or Mobile Number" : "Email Address"}
            </label>

            <div className="login-input-wrap">
              {role === "citizen" ? (
                <Smartphone size={19} />
              ) : (
                <Mail size={19} />
              )}

              <input
                type="text"
                placeholder={
                  role === "citizen"
                    ? "Enter email or mobile number"
                    : "Enter your official email"
                }
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="login-password-heading">
              <label>Password</label>
              <button
                type="button"
                onClick={() =>
                  setMessage(
                    "Password recovery is not currently available. Please contact your administrator."
                  )
                }
              >
                Forgot password?
              </button>
            </div>

            <div className="login-input-wrap">
              <LockKeyhole size={19} />

              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isSubmitting}
              />

              <button
                type="button"
                className="password-eye"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>

            <button
              type="submit"
              className="login-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Signing in..." : "Sign In"}
              {!isSubmitting && <ArrowRight size={18} />}
            </button>

            {message && (
              <div className="login-message" role="alert">
                {message}
              </div>
            )}
          </form>

          {role === "citizen" && (
            <div className="login-register">
              Citizens can submit grievances without an account.
              <Link to="/complaint">Register a complaint</Link>
            </div>
          )}

          <div className="login-security-note">
            <ShieldCheck size={17} />
            <span>Your information is handled with care.</span>
          </div>

          <div className="login-disclaimer">
            Secure access for authorized personnel
          </div>
        </div>
      </div>
    </div>
  );
}
