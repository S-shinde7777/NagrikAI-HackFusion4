
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Globe,
  Mic,
  Send,
  ShieldCheck,
  User,
  MapPin,
  AlertTriangle,
  FileText,
  LockKeyhole,
  RotateCcw
} from "lucide-react";
import { Link } from "react-router-dom";
import "./CitizenChat.css";

const translations = {
  English: {
    title: "Citizen Grievance Assistant",
    subtitle: "Tell us your concern. We are here to help.",
    welcome: "Namaste! Welcome to NagrikAI. Please describe your problem. You can write in your preferred language.",
    placeholder: "Describe your grievance here...",
    send: "Send",
    draft: "Complaint Draft Preview",
    category: "Suggested Category",
    location: "Location",
    urgency: "Urgency",
    description: "Description",
    review: "Review Complaint",
    confirm: "Confirm & Submit",
    reset: "Start New Complaint"
  },
  Marathi: {
    title: "नागरिक तक्रार सहाय्यक",
    subtitle: "तुमची समस्या सांगा. आम्ही मदतीसाठी आहोत.",
    welcome: "नमस्कार! NagrikAI मध्ये आपले स्वागत आहे. कृपया तुमची समस्या सांगा.",
    placeholder: "तुमची तक्रार येथे लिहा...",
    send: "पाठवा",
    draft: "तक्रारीचा मसुदा",
    category: "सुचवलेली श्रेणी",
    location: "ठिकाण",
    urgency: "तातडी",
    description: "तक्रारीचे वर्णन",
    review: "तक्रार तपासा",
    confirm: "पुष्टी करा",
    reset: "नवीन तक्रार सुरू करा"
  },
  Hindi: {
    title: "नागरिक शिकायत सहायक",
    subtitle: "अपनी समस्या बताएं। हम आपकी मदद के लिए हैं।",
    welcome: "नमस्ते! NagrikAI में आपका स्वागत है। कृपया अपनी समस्या बताएं।",
    placeholder: "अपनी शिकायत यहां लिखें...",
    send: "भेजें",
    draft: "शिकायत का प्रारूप",
    category: "सुझाई गई श्रेणी",
    location: "स्थान",
    urgency: "प्राथमिकता",
    description: "शिकायत का विवरण",
    review: "शिकायत जांचें",
    confirm: "पुष्टि करें",
    reset: "नई शिकायत शुरू करें"
  }
};

export default function CitizenChat() {
  const [language, setLanguage] = useState("English");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");

  const t = translations[language];

  const sendMessage = () => {
    const value = message.trim();

    if (!value) return;

    setMessages((previous) => [
      ...previous,
      { role: "user", text: value }
    ]);

    setMessage("");
    setError("");

    // Frontend demo only. Actual AI classification will come from backend.
    setDraft({
      description: value,
      category: "Awaiting AI classification",
      location: "Not provided",
      urgency: "Awaiting assessment",
      sensitive: "Awaiting policy check",
      identityHiding: "Awaiting policy check"
    });

    setMessages((previous) => [
      ...previous,
      { role: "assistant", text: "Thank you. Your complaint draft has been prepared for review. Please check the details before submission. This is a frontend demonstration; no AI classification has been performed yet." }
    ]);
  };

  const startVoiceInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Voice input is not supported in this browser. Please use text input.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang =
      language === "Marathi" ? "mr-IN" :
      language === "Hindi" ? "hi-IN" : "en-IN";

    recognition.interimResults = false;

    recognition.onstart = () => setListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setMessage((previous) =>
        previous ? `${previous} ${transcript}` : transcript
      );
    };

    recognition.onerror = () => {
      setError("Voice input could not be completed. Please try again.");
      setListening(false);
    };

    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const submitDemo = () => {
    setConfirmed(true);
  };

  const resetChat = () => {
    setMessages([]);
    setDraft(null);
    setConfirmed(false);
    setMessage("");
    setError("");
  };

  if (confirmed) {
    return (
      <div className="citizen-page">
        <div className="success-card">
          <div className="success-icon">
            <CheckCircle2 size={55} />
          </div>
          <h1>Review Confirmed!</h1>
          <p>
            Your complaint draft has been confirmed in this frontend demo.
            No actual grievance has been submitted to the backend.
          </p>
          <div className="demo-reference">
            <span>DEMO STATUS</span>
            <strong>Confirmation Preview</strong>
          </div>
          <button className="citizen-primary" onClick={resetChat}>
            <RotateCcw size={17} /> {t.reset}
          </button>
          <Link to="/" className="citizen-back">Back to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="citizen-page">
      <div className="citizen-topbar">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} /> Back to Home
        </Link>

        <div className="language-selector">
          <Globe size={17} />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option>English</option>
            <option>Marathi</option>
            <option>Hindi</option>
          </select>
        </div>
      </div>

      <div className="citizen-heading">
        <div className="citizen-heading-icon">
          <Bot size={28} />
        </div>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
        <span className="demo-label">
          FRONTEND DEMO · NO REAL SUBMISSION
        </span>
      </div>

      <div className="citizen-layout">
        <section className="chat-panel">
          <div className="chat-panel-header">
            <div className="assistant-avatar"><Bot size={22} /></div>
            <div>
              <strong>NagrikAI Assistant</strong>
              <small><span className="online-dot"></span> Demo interface</small>
            </div>
            <ShieldCheck className="chat-shield" size={22} />
          </div>

          <div className="chat-messages">
            <div className="chat-bubble assistant-bubble">
              <div className="bubble-avatar"><Bot size={16} /></div>
              <div>{t.welcome}</div>
            </div>

            {messages.map((item, index) => (
              <div
                className={`chat-bubble ${
                  item.role === "user" ? "user-bubble" : "assistant-bubble"
                }`}
                key={index}
              >
                {item.role === "user" ?
                  <User size={16} /> : <Bot size={16} />}
                <div>{item.text}</div>
              </div>
            ))}
          </div>

          {error && <div className="chat-error">{error}</div>}

          <div className="chat-input-area">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={t.placeholder}
              rows={3}
            />

            <div className="chat-input-actions">
              <button
                className={`voice-button ${listening ? "listening" : ""}`}
                onClick={startVoiceInput}
                title="Voice input"
                type="button"
              >
                <Mic size={19} />
                {listening ? "Listening..." : "Voice"}
              </button>

              <button
                className="send-button"
                onClick={sendMessage}
                type="button"
                disabled={!message.trim()}
              >
                {t.send} <Send size={16} />
              </button>
            </div>
          </div>

          <div className="chat-privacy">
            <LockKeyhole size={14} />
            Do not enter unnecessary personal or sensitive information in this demo.
          </div>
        </section>

        <aside className="draft-panel">
          <div className="draft-heading">
            <div className="draft-icon"><FileText size={20} /></div>
            <div>
              <h2>{t.draft}</h2>
              <p>Review before submission</p>
            </div>
          </div>

          {!draft ? (
            <div className="empty-draft">
              <FileText size={40} />
              <h3>Your complaint draft will appear here</h3>
              <p>Describe your concern in the chat to prepare a draft.</p>
            </div>
          ) : (
            <>
              <div className="draft-field">
                <label>{t.description}</label>
                <p>{draft.description}</p>
              </div>

              <div className="draft-field">
                <label>{t.category}</label>
                <p>{draft.category}</p>
              </div>

              <div className="draft-field">
                <label><MapPin size={14} /> {t.location}</label>
                <p>{draft.location}</p>
              </div>

              <div className="draft-field">
                <label><AlertTriangle size={14} /> {t.urgency}</label>
                <p>{draft.urgency}</p>
              </div>

              <div className="policy-preview">
                <ShieldCheck size={19} />
                <div>
                  <strong>Safety policy check pending</strong>
                  <p>Sensitive and identity-hiding flags must be checked using the category master before any automated action.</p>
                </div>
              </div>

              <div className="draft-notice">
                <LockKeyhole size={15} />
                AI classification and policy checks have not yet run.
              </div>

              <button
                className="citizen-primary review-button"
                onClick={submitDemo}
              >
                {t.confirm} <ArrowRight size={17} />
              </button>
            </>
          )}
        </aside>
      </div>

      <div className="citizen-footer">
        <ShieldCheck size={16} />
        NagrikAI · HackFusion 4.0 · Synthetic demonstration environment
      </div>
    </div>
  );
}
