
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Globe,
  LoaderCircle,
  Mic,
  Send,
  ShieldCheck,
  User,
  MapPin,
  AlertTriangle,
  FileText,
  LockKeyhole,
  RotateCcw,
} from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api";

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
  const [taluka, setTaluka] = useState("");
  const [locality, setLocality] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState(null);
  const [confirmed, setConfirmed] = useState(null);
  const [listening, setListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [policyAnswers, setPolicyAnswers] = useState({});
  const [policyNotice, setPolicyNotice] = useState("");
  const [offlinePending, setOfflinePending] = useState(() => {
    try {
      const saved = localStorage.getItem("nagrikai_pending_submission");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const recognitionRef = useRef(null);

  const t = translations[language];

  useEffect(() => () => {
    recognitionRef.current?.abort();
  }, []);

  const getErrorMessage = (requestError) =>
    requestError.response?.data?.message ||
    requestError.message ||
    "Unable to process your request. Please try again.";

  const sendMessage = async () => {
    const value = message.trim();
    if (!value) return;

    setMessages((previous) => [
      ...previous,
      { role: "user", text: value }
    ]);
    setMessage("");
    setError("");
    setSubmitting(true);

    try {
      const idempotencyKey =
        offlinePending?.idempotency_key ||
        `IDEM-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

      const payload = {
        complaint_text: value,
        language,
        broad_location_taluka: taluka.trim() || null,
        broad_location_locality: locality.trim() || null,
        idempotency_key: idempotencyKey,
        policy_answers: policyAnswers,
      };

      localStorage.setItem("nagrikai_pending_submission", JSON.stringify(payload));
      setOfflinePending(payload);

      const response = await api.post("/grievances/text", payload, {
        headers: { "Idempotency-Key": idempotencyKey },
      });

      localStorage.removeItem("nagrikai_pending_submission");
      setOfflinePending(null);

      const grievance = response.data.grievance;
      setDraft(grievance);
      if (grievance.draft_resume_token) {
        localStorage.setItem(
          "nagrikai_last_draft",
          JSON.stringify({
            grievance_id: grievance.grievance_id,
            resume_token: grievance.draft_resume_token,
          })
        );
      }

      let assistantText =
        grievance.clarification_required &&
        grievance.clarification_question
          ? grievance.clarification_question
          : grievance.adversarial_detected
            ? "Your genuine complaint has been analysed safely. Unauthorized instructions were isolated and logged without affecting system permissions."
            : "Your complaint draft has been analysed. Please review the details and confirm when ready.";

      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: assistantText }
      ]);
    } catch (requestError) {
      setError(`${getErrorMessage(requestError)} (Saved locally with idempotency key for safe retry.)`);
      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: "Connection interrupted. Your report is saved locally and can be retried safely without creating a duplicate grievance." }
      ]);
    } finally {
      setSubmitting(false);
    }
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
    recognitionRef.current = recognition;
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

  const submitClarification = async () => {
    if (!draft?.grievance_id || !message.trim()) return;
    setSubmitting(true);
    setError("");

    try {
      const response = await api.post(
        `/grievances/${encodeURIComponent(draft.grievance_id)}/clarification`,
        { clarification_response: message.trim() }
      );

      setMessages((previous) => [
        ...previous,
        { role: "user", text: message.trim() },
        {
          role: "assistant",
          text: response.data.clarification_required
            ? response.data.clarification_question
            : "Clarification processed. You can now review and confirm the complaint.",
        }
      ]);
      setMessage("");
      setDraft((previous) => ({
        ...previous,
        status: response.data.status,
        clarification_required: response.data.clarification_required,
        clarification_question: response.data.clarification_question,
        human_review_required: response.data.human_review_required,
      }));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmGrievance = async () => {
    if (!draft?.grievance_id) return;
    setSubmitting(true);
    setError("");

    try {
      const response = await api.post(
        `/grievances/${encodeURIComponent(draft.grievance_id)}/confirm`
      );
      setConfirmed(response.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const savePolicyAnswers = async () => {
    if (!draft?.grievance_id) return;
    setSubmitting(true);
    setError("");
    setPolicyNotice("");
    try {
      const res = await api.post(
        `/extensions/grievances/${encodeURIComponent(draft.grievance_id)}/policy-answers`,
        { answers: policyAnswers }
      );
      setDraft((prev) => ({
        ...prev,
        missing_required_fields: res.data.missing_required_fields || [],
      }));
      setPolicyNotice("Additional policy answers saved.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const retryPendingSubmission = async () => {
    if (!offlinePending) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await api.post("/grievances/text", offlinePending, {
        headers: { "Idempotency-Key": offlinePending.idempotency_key },
      });
      localStorage.removeItem("nagrikai_pending_submission");
      setOfflinePending(null);
      setDraft(res.data.grievance);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.data.idempotent_replay
            ? `Reconnected! Returned your existing draft ${res.data.grievance.grievance_id} with zero duplicates.`
            : `Reconnected! Draft ${res.data.grievance.grievance_id} saved safely.`,
        },
      ]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const resumeSavedDraft = async () => {
    try {
      const raw = localStorage.getItem("nagrikai_last_draft");
      if (!raw) {
        setError("No saved draft found on this device.");
        return;
      }
      const saved = JSON.parse(raw);
      const res = await api.get(
        `/extensions/drafts/${encodeURIComponent(saved.grievance_id)}/resume?resume_token=${encodeURIComponent(saved.resume_token)}`
      );
      setDraft({
        ...res.data.grievance,
        intake: { summary: res.data.grievance.complaint_text, urgency: res.data.grievance.priority },
        classification: { category: res.data.grievance.category_id, subcategory: res.data.grievance.subcategory },
      });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Resumed saved draft ${res.data.grievance.grievance_id} securely.` },
      ]);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const resetChat = () => {
    setMessages([]);
    setDraft(null);
    setConfirmed(null);
    setMessage("");
    setError("");
    setTaluka("");
    setLocality("");
    setPolicyAnswers({});
    setPolicyNotice("");
  };

  if (confirmed) {
    return (
      <main className="grid min-h-[calc(100vh-86px)] place-items-center bg-slate-50 px-4 py-12">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-teal-100 text-teal-700">
            <CheckCircle2 size={48} />
          </div>
          <h1 className="mt-5 text-3xl font-extrabold text-slate-900">Complaint Submitted</h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">{confirmed.message}</p>
          <div className="mt-6 rounded-2xl bg-slate-50 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Reference Number</p>
            <strong className="mt-2 block text-xl text-teal-700">{confirmed.data?.grievance_id}</strong>
            {confirmed.data?.human_review_required && (
              <p className="mt-3 text-xs font-semibold text-amber-700">This grievance requires human review.</p>
            )}
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={resetChat} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700">
              <RotateCcw size={17} /> {t.reset}
            </button>
            <Link to="/track" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white">
              Track Complaint <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-86px)] bg-slate-50 px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-700">
          <ArrowLeft size={17} /> Back to Home
        </Link>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <Globe size={16} className="text-teal-700" />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="text-sm font-semibold text-slate-700 outline-none"
          >
            <option>English</option>
            <option>Marathi</option>
            <option>Hindi</option>
          </select>
        </div>
      </div>

      <div className="mb-7 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-100 text-teal-700">
          <Bot size={28} />
        </div>
        <h1 className="mt-4 text-3xl font-extrabold text-slate-900">{t.title}</h1>
        <p className="mt-2 text-sm text-slate-500">{t.subtitle}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_.75fr]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-100 text-teal-700"><Bot size={21} /></div>
            <div>
              <strong className="block text-sm text-slate-800">NagrikAI Assistant</strong>
              <small className="text-xs text-teal-700">Backend connected</small>
            </div>
            <ShieldCheck className="ml-auto text-teal-700" size={22} />
          </div>

          <div className="h-[390px] space-y-4 overflow-y-auto bg-slate-50/60 px-5 py-5">
            <div className="flex max-w-[85%] items-start gap-2 rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm leading-6 text-slate-700 shadow-sm">
              <Bot size={16} className="mt-1 shrink-0 text-teal-700" />
              {t.welcome}
            </div>
            {messages.map((item, index) => (
              <div
                key={index}
                className={`flex max-w-[85%] items-start gap-2 rounded-2xl px-4 py-3 text-sm leading-6 ${
                  item.role === "user"
                    ? "ml-auto rounded-tr-sm bg-teal-700 text-white"
                    : "rounded-tl-sm bg-white text-slate-700 shadow-sm"
                }`}
              >
                {item.role === "user" ? <User size={16} className="mt-1 shrink-0" /> : <Bot size={16} className="mt-1 shrink-0 text-teal-700" />}
                <div>{item.text}</div>
              </div>
            ))}
            {submitting && (
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <LoaderCircle size={16} className="animate-spin" /> Analysing complaint...
              </div>
            )}
          </div>

          {error && <div className="mx-5 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {(offlinePending || localStorage.getItem("nagrikai_last_draft")) && (
            <div className="mx-5 mt-3 flex flex-wrap gap-2">
              {offlinePending && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={retryPendingSubmission}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                >
                  Retry Pending Submission (Idempotent)
                </button>
              )}
              {localStorage.getItem("nagrikai_last_draft") && !draft && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={resumeSavedDraft}
                  className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                >
                  Resume Saved Draft
                </button>
              )}
            </div>
          )}

          <div className="p-5">
            <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input value={taluka} onChange={(event) => setTaluka(event.target.value)} placeholder="Taluka (optional)" className="h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-100" />
              <input value={locality} onChange={(event) => setLocality(event.target.value)} placeholder="Locality (optional)" className="h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-100" />
            </div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !submitting) {
                  e.preventDefault();
                  draft?.clarification_required ? submitClarification() : sendMessage();
                }
              }}
              placeholder={t.placeholder}
              rows={3}
              className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <button
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold ${listening ? "border-teal-300 bg-teal-50 text-teal-700" : "border-slate-200 text-slate-600"}`}
                onClick={startVoiceInput}
                title="Voice input"
                type="button"
              >
                <Mic size={19} />
                {listening ? "Listening..." : "Voice"}
              </button>
              <button
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
                onClick={draft?.clarification_required ? submitClarification : sendMessage}
                type="button"
                disabled={!message.trim() || submitting}
              >
                {t.send} <Send size={16} />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
            <LockKeyhole size={14} />
            Avoid sharing passwords or unnecessary sensitive personal details.
          </div>
        </section>

        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-100 text-teal-700"><FileText size={20} /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-800">{t.draft}</h2>
              <p className="text-xs text-slate-500">Review before submission</p>
            </div>
          </div>
          {!draft ? (
            <div className="grid min-h-72 place-items-center text-center text-slate-400">
              <div>
                <FileText size={40} className="mx-auto" />
                <h3 className="mt-4 text-sm font-bold text-slate-700">Your complaint draft will appear here</h3>
                <p className="mt-2 text-xs">Describe your concern to begin.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-3 py-5 text-sm">
                <DraftField label={t.description} value={draft.intake?.summary || message} />
                <DraftField label={t.category} value={draft.classification?.category || draft.classification?.subcategory || "Human review required"} />
                <DraftField label={t.location} value={[taluka, locality].filter(Boolean).join(", ") || "Not provided"} icon={<MapPin size={14} />} />
                <DraftField label={t.urgency} value={draft.intake?.urgency || draft.intake?.priority || "Assessing"} icon={<AlertTriangle size={14} />} />
              </div>
              <div className="rounded-xl bg-teal-50 p-4 text-teal-800">
                <div className="flex gap-2">
                  <ShieldCheck size={18} className="shrink-0" />
                  <div>
                    <strong className="block text-sm">{draft.human_review_required ? "Human review required" : "Policy check passed"}</strong>
                    <p className="mt-1 text-xs leading-5">{draft.human_review_reason || "The grievance has been safely prepared for review."}</p>
                  </div>
                </div>
              </div>
              {Array.isArray(draft.missing_required_fields) && draft.missing_required_fields.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <strong className="block mb-2">Additional Required Questions (Policy {draft.policy_version || "Active"})</strong>
                  <div className="space-y-2">
                    {draft.missing_required_fields.map((fid) => {
                      const def = (draft.required_field_definitions || []).find((f) => f.field_id === fid);
                      return (
                        <label key={fid} className="block">
                          <span className="font-semibold">{def?.prompt || fid}</span>
                          <input
                            type="text"
                            value={policyAnswers[fid] ?? ""}
                            onChange={(e) => setPolicyAnswers((p) => ({ ...p, [fid]: e.target.value }))}
                            placeholder={def?.constraint || "Enter answer..."}
                            className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs"
                          />
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={savePolicyAnswers}
                    className="mt-2 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Save Answers
                  </button>
                  {policyNotice && <p className="mt-1 text-emerald-700 font-semibold">{policyNotice}</p>}
                </div>
              )}
              {draft.clarification_required ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800">
                  Please provide the requested clarification in the chat before confirmation.
                </div>
              ) : (
                <button type="button" onClick={confirmGrievance} disabled={submitting} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60">
                  {submitting ? <LoaderCircle size={17} className="animate-spin" /> : null}
                  {t.confirm} <ArrowRight size={17} />
                </button>
              )}
            </>
          )}
        </aside>
      </div>
      </div>
    </main>
  );
}

function DraftField({ label, value, icon }) {
  return (
    <div className="rounded-xl border border-slate-100 p-3">
      <label className="flex items-center gap-1 text-xs font-bold text-slate-400">{icon}{label}</label>
      <p className="mt-1 text-sm font-semibold text-slate-700">{String(value || "Not available")}</p>
    </div>
  );
}
