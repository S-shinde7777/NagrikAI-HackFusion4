import { useEffect, useState } from "react";
import "./App.css";

function App() {
  const [serverStatus, setServerStatus] = useState("checking");
  const [serverMessage, setServerMessage] = useState("");

  useEffect(() => {
    const apiUrl = import.meta.env.VITE_API_URL;

    fetch(`${apiUrl}/api/health`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend connection failed");
        }

        return response.json();
      })
      .then((data) => {
        setServerStatus("online");
        setServerMessage(data.message);
      })
      .catch((error) => {
        console.error(error);
        setServerStatus("offline");
        setServerMessage("Unable to connect to backend");
      });
  }, []);

  return (
    <main className="app">
      <nav className="navbar">
        <div className="brand">
          <div className="brand-logo">N</div>
          <span>NagrikAI</span>
        </div>

        <span className="project-label">HACKFUSION 4</span>
      </nav>

      <section className="hero">
        <div className="hero-tag">
          <span className="tag-dot"></span>
          AGENTIC GRIEVANCE SYSTEM
        </div>

        <h1>
          Your voice.
          <br />
          <span>Your right.</span>
        </h1>

        <p className="hero-description">
          A smarter way to raise concerns, track grievances,
          and connect citizens with the right departments.
        </p>

        <div className="status-card">
          <div className="status-info">
            <span className="status-label">BACKEND STATUS</span>
            <strong>
              {serverStatus === "checking" && "Checking connection..."}
              {serverStatus === "online" && "Connected"}
              {serverStatus === "offline" && "Disconnected"}
            </strong>
            <p>{serverMessage}</p>
          </div>

          <div className={`status-indicator ${serverStatus}`}>
            <span></span>
          </div>
        </div>

        <div className="hero-footer">
          <span>TEAM PIKACHU</span>
          <span>DEVELOPMENT BUILD 01</span>
        </div>
      </section>
    </main>
  );
}

export default App;