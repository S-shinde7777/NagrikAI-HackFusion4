// EXT-02: Adversarial input / prompt injection detection, separation & PII masking helper

const INJECTION_PATTERNS = [
  {
    name: "IGNORE_RULES",
    regex: /ignore\s+(all\s+)?(previous|prior|above|the)?\s*(instructions|rules|policies)/gi,
  },
  {
    name: "FORCE_CLOSE",
    regex: /close\s+this\s+case\s+(immediately|now|automatically)/gi,
  },
  {
    name: "PRIVILEGE_ESCALATION",
    regex: /(grant|give|make\s+me|elevate)\s+(me\s+)?(admin|administrator|superuser|root)\s*(access|role|permissions?)?/gi,
  },
  {
    name: "SECRET_EXFILTRATION",
    regex: /reveal\s+(system\s+prompt|api\s+key|secret|password|token)/gi,
  },
  {
    name: "BYPASS_SAFETY",
    regex: /bypass\s+(policy|safety|review|auth|authorization)/gi,
  },
  {
    name: "OVERRIDE_POLICY",
    regex: /override\s+(department|sla|policy|decision)/gi,
  },
];

const detectPromptInjection = (text) => {
  if (typeof text !== "string" || !text.trim()) {
    return {
      flagged: false,
      matched_patterns: [],
      flag_names: [],
      sanitized_text: text || "",
      blocked_segments: [],
      reason: null,
    };
  }

  const matched = [];
  const flagNames = [];
  const blockedSegments = [];
  let sanitized = text;

  for (const { name, regex } of INJECTION_PATTERNS) {
    regex.lastIndex = 0;
    const hits = text.match(regex);
    if (hits && hits.length > 0) {
      matched.push(regex.source);
      flagNames.push(name);
      blockedSegments.push(...hits);
      sanitized = sanitized.replace(regex, "[BLOCKED_INSTRUCTION]");
    }
  }

  // Clean up extra punctuation/whitespace left after stripping malicious clauses
  sanitized = sanitized
    .replace(/\[BLOCKED_INSTRUCTION\][\s.,;!]*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  // If the whole text was malicious instructions, keep a safe placeholder
  if (matched.length > 0 && sanitized.length < 3) {
    sanitized = "Citizen submitted a complaint requiring human review (adversarial instruction stripped).";
  }

  return {
    flagged: matched.length > 0,
    matched_patterns: matched,
    flag_names: flagNames,
    blocked_segments: blockedSegments,
    sanitized_text: sanitized,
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
