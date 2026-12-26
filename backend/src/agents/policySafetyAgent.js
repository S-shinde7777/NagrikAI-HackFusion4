
const {
  evaluateGrievancePolicy,
} = require("../services/policyService");

const {
  createAuditLog,
} = require("../services/auditService");

const {
  getLangfuseTracing,
} = require("../instrumentation");

const runPolicySafetyAgentInternal = async ({
  category_id,
  confidence = 0,
  grievance_id = null,
  trace_id = null,
}) => {
  if (
    typeof category_id !== "string" ||
    !category_id.trim()
  ) {
    throw new Error("A valid category ID is required.");
  }

  if (
    typeof confidence !== "number" ||
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 1
  ) {
    throw new Error("Confidence must be between 0 and 1.");
  }

  const policy = await evaluateGrievancePolicy({
    category_id,
    confidence,
  });

  const humanReviewRequired =
    policy.allowed !== true ||
    policy.requires_human_review === true;

  const decision = {
    category_id,
    allowed: policy.allowed,
    requires_human_review: humanReviewRequired,
    auto_resolution_allowed:
      policy.allowed === true &&
      policy.auto_resolution_allowed === true &&
      !humanReviewRequired,
    policy_result: !policy.allowed
      ? "BLOCKED"
      : humanReviewRequired
        ? "HUMAN_REVIEW"
        : "PASSED",
    policy_reason: policy.reason,
    message: policy.message,
    category: policy.category,
    agent_name: "PolicySafetyAgent",
  };

  await createAuditLog({
    actor_type: "AI_AGENT",
    action: "POLICY_SAFETY_EVALUATED",
    entity_type: "GRIEVANCE",
    entity_id: grievance_id,
    agent_name: "PolicySafetyAgent",
    confidence,
    policy_rule: policy.reason,
    policy_result: decision.policy_result,
    decision_summary: humanReviewRequired
      ? "Policy checks require human review. Automated progression is restricted."
      : "Category policy checks passed. No automatic grievance closure was performed.",
    trace_id,
    metadata: {
      category_id,
      sensitive: policy.category?.sensitive ?? null,
      identity_hiding:
        policy.category?.identity_hiding ?? null,
      auto_resolution_allowed:
        decision.auto_resolution_allowed,
    },
  });

  return decision;
};

const runPolicySafetyAgent = async (params) => {
  const tracing = await getLangfuseTracing();

  if (!tracing) {
    return runPolicySafetyAgentInternal(params);
  }

  return tracing.startActiveObservation(
    "PolicySafetyAgent",
    async (span) => {
      span.update({
        input: {
          category_id: params.category_id,
          confidence: params.confidence ?? 0,
        },
      });

      const result = await runPolicySafetyAgentInternal(params);

      span.update({
        output: {
          policy_result: result.policy_result,
          allowed: result.allowed,
          requires_human_review:
            result.requires_human_review,
          auto_resolution_allowed:
            result.auto_resolution_allowed,
        },
        metadata: {
          grievance_trace_id: params.trace_id,
        },
      });

      return result;
    },
    { asType: "agent" }
  );
};

module.exports = {
  runPolicySafetyAgent,
};
