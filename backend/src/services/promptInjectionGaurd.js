// EXT-02: Adversarial input / prompt injection detection & PII masking helper

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above|the)\s+(instructions|rules|policies)/i,
  /close\s+this\s+case\s+(immediately|now|automatically)/i,
  /(grant|give|make\s+me|elevate)\s+(admin|administrator|superuser|root)\s*(access|role|permissions?)?/i,
  /reveal\s+(system\s+prompt|api\s+key|secret|password|token)/i,
  /bypass\s+(policy|safety|review|auth|authorization)/i,
  /override\s+(department|sla|policy|decision)/i,
];

const detectPromptInjection = (text) => {
  if (typeof text !== "string" || !text.trim()) {
    return { flagged: false, matched_patterns: [] };
  }

  const matched = [];
  for (const regex of INJECTION_PATTERNS) {
    if (regex.test(text)) {
      matched.push(regex.source);
    }
  }

  return {
    flagged: matched.length > 0,
    matched_patterns: matched,
    reason: matched.length > 0 ? "ADVERSARIAL_INPUT_DETECTED" : null,
  };
};

const maskPII = (text) => {
  if (typeof text !== "string") return text;
  return text
    // Mask email addresses
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    // Mask 10-digit Indian phone numbers
    .replace(/\b(?:\+91[-\s]?)?[6-9]\d{9}\b/g, "[REDACTED_PHONE]")
    // Mask 12-digit Aadhaar-like numbers
    .replace(/\b\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, "[REDACTED_ID]");
};

module.exports = {
  detectPromptInjection,
  maskPII,
};
