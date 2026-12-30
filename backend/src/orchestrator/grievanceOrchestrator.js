const Grievance = require("../models/Grievance");

const { createGrievanceDraft } = require("../services/grievanceService");
const mongoose = require("mongoose");
const { assignDuplicateGroup } = require("../services/duplicateGroupService");

const { analyzeComplaint } = require("../agents/intakeAgent");
const { classifyComplaint } = require("../agents/classificationAgent");
const { analyzeWithRAG } = require("../agents/ragAgent");
const { detectDuplicates } = require("../agents/duplicateAgent");
const { runPolicySafetyAgent } = require("../agents/policySafetyAgent");

const { createAuditLog } = require("../services/auditService");
const { getLangfuseTracing } = require("../instrumentation");
const { detectPromptInjection, maskPII } = require("../services/promptInjectionGaurd");
const { getActivePolicyFieldsForCategory, validateAnswersForRule } = require("../services/livePolicyService");

// Centralized audit wrapper for agents that do not log their own execution.
const runAuditedAgent = async ({
  agent_name,
  action,
  grievance_id,
  trace_id,
  execute,
  getMetadata,
  getConfidence,
  getDecisionSummary,
}) => {
  try {
    const tracing = await getLangfuseTracing();

    const result = tracing
      ? await tracing.startActiveObservation(agent_name, async (span) => {
          span.update({
            input: {
              agent: agent_name,
            },
          });

          const agentResult = await execute();

          span.update({
            output: {
              decision_summary: getDecisionSummary(agentResult),
              model: agentResult?.model || agentResult?.model_name || null,
              confidence: getConfidence ? getConfidence(agentResult) : null,
              metadata: getMetadata(agentResult),
            },
          });

          return agentResult;
        })
      : await execute();

    await createAuditLog({
      actor_type: "AI_AGENT",
      action,
      entity_type: "GRIEVANCE",
      entity_id: grievance_id,
      agent_name,
      model_name: result?.model || result?.model_name || null,
      confidence: getConfidence ? getConfidence(result) : null,
      decision_summary: getDecisionSummary(result),
      action_status: "SUCCESS",
      trace_id,
      metadata: getMetadata(result),
    });

    return result;
  } catch (error) {
    try {
      await createAuditLog({
        actor_type: "AI_AGENT",
        action: `${action}_FAILED`,
        entity_type: "GRIEVANCE",
        entity_id: grievance_id,
        agent_name,
        decision_summary: `${agent_name} execution failed.`,
        action_status: "FAILED",
        error_message: error.message,
        trace_id,
      });
    } catch (auditError) {
      console.error(
        `${agent_name} failure audit could not be recorded:`,
        auditError.message,
      );
    }

    throw error;
  }
};

const processGrievanceDraftInternal = async (input) => {
  const draft = await createGrievanceDraft(input);

  const { grievance_id, trace_id } = draft;

  // EXT-02: Treat complaint text as untrusted input; detect & separate malicious instructions
  const injectionCheck = detectPromptInjection(input.complaint_text);
  const safeComplaintText = injectionCheck.flagged
    ? injectionCheck.sanitized_text
    : input.complaint_text;

  if (injectionCheck.flagged) {
    await createAuditLog({
      actor_type: "SYSTEM",
      action: "PROMPT_INJECTION_BLOCKED",
      entity_type: "GRIEVANCE",
      entity_id: grievance_id,
      agent_name: "PromptInjectionGuard",
      policy_rule: "UNTRUSTED_INPUT_ISOLATION",
      policy_result: "BLOCKED",
      decision_summary: `Blocked adversarial instruction(s) [${injectionCheck.flag_names.join(", ")}] while preserving genuine grievance processing.`,
      action_status: "SUCCESS",
      trace_id,
      metadata: {
        flag_names: injectionCheck.flag_names,
        blocked_count: injectionCheck.blocked_segments.length,
        redacted_sample: maskPII(injectionCheck.blocked_segments.join(" | ").slice(0, 200)),
        permissions_modified: false,
      },
    });
  }

  try {
    // Step 1: Intake Agent (receives sanitized text so injected instructions cannot hijack the agent)
    const intakeResult = await runAuditedAgent({
      agent_name: "IntakeAgent",
      action: "INTAKE_ANALYSIS_COMPLETED",
      grievance_id,
      trace_id,
      execute: () => analyzeComplaint(safeComplaintText),
      getMetadata: (result) => ({
        language: result.language || null,
        sentiment: result.sentiment || null,
        urgency: result.urgency || null,
        clarification_required: result.clarification_required === true,
        adversarial_sanitized: injectionCheck.flagged,
      }),
      getConfidence: (result) =>
        typeof result.confidence === "number" ? result.confidence : null,
      getDecisionSummary: (result) =>
        result.clarification_required === true
          ? "Intake analysis completed. Additional citizen clarification is required."
          : "Intake analysis completed successfully.",
    });

    // Step 2: Classification Agent
    const classificationResult = await runAuditedAgent({
      agent_name: "ClassificationAgent",
      action: "CLASSIFICATION_COMPLETED",
      grievance_id,
      trace_id,
      execute: () => classifyComplaint(safeComplaintText),
      getMetadata: (result) => ({
        category_id: result.category_id || null,
        subcategory: result.subcategory || null,
        needs_human_review: result.needs_human_review === true,
      }),
      getConfidence: (result) =>
        typeof result.confidence === "number" ? result.confidence : null,
      getDecisionSummary: (result) =>
        result.decision_summary || "Complaint classification completed.",
    });

    // Step 3: Policy & Safety Agent
    let policyResult = null;

    if (classificationResult.category_id) {
      policyResult = await runPolicySafetyAgent({
        category_id: classificationResult.category_id,
        confidence: classificationResult.confidence,
        grievance_id,
        trace_id,
      });
    }

    // Step 4: Decide whether further analysis is permitted
    const canRunFurtherAnalysis =
      Boolean(classificationResult.category_id) &&
      classificationResult.needs_human_review !== true &&
      intakeResult.clarification_required !== true &&
      policyResult?.allowed === true &&
      policyResult?.requires_human_review !== true;

    let ragResult = null;
    let duplicateResult = null;

    if (canRunFurtherAnalysis) {
      // Step 5: RAG Agent
      ragResult = await runAuditedAgent({
        agent_name: "RAGAgent",
        action: "RAG_ANALYSIS_COMPLETED",
        grievance_id,
        trace_id,
        execute: () => analyzeWithRAG(input.complaint_text),
        getMetadata: (result) => ({
          evidence_available: result.evidence_available === true,
          retrieved_cases_count: Array.isArray(result.retrieved_cases)
            ? result.retrieved_cases.length
            : Array.isArray(result.retrieved_case_ids)
              ? result.retrieved_case_ids.length
              : 0,
          protected_record: result.protected_record === true,
        }),
        getDecisionSummary: (result) =>
          result.evidence_available === true
            ? "RAG analysis completed with historical evidence."
            : "RAG analysis completed without sufficient historical evidence.",
      });

      // Step 6: Duplicate Detection Agent
      duplicateResult = await runAuditedAgent({
        agent_name: "DuplicateDetectionAgent",
        action: "DUPLICATE_DETECTION_COMPLETED",
        grievance_id,
        trace_id,
        execute: () =>
          detectDuplicates({
            complaint_text: input.complaint_text,
            category_id: classificationResult.category_id,
            broad_location_taluka: input.broad_location_taluka,
            broad_location_locality: input.broad_location_locality,
            exclude_grievance_id: grievance_id,
          }),
        getMetadata: (result) => ({
          candidates_checked: result.candidates_checked || 0,
          possible_duplicates_found: Array.isArray(
            result.possible_duplicate_ids,
          )
            ? result.possible_duplicate_ids.length
            : 0,
          requires_human_review: result.requires_human_review === true,
        }),
        getDecisionSummary: (result) =>
          result.requires_human_review === true
            ? "Duplicate detection completed. Possible matches require human review."
            : "Duplicate detection completed. No human review was required.",
      });
    }

    // Step 7: Determine human-review requirements
    const reviewReasons = [];

    if (!classificationResult.category_id) {
      reviewReasons.push("CATEGORY_NOT_VERIFIED");
    }

    if (classificationResult.needs_human_review === true) {
      reviewReasons.push("CLASSIFICATION_REQUIRES_REVIEW");
    }

    if (!policyResult || policyResult.allowed !== true) {
      reviewReasons.push("POLICY_NOT_PASSED");
    }

    if (policyResult?.requires_human_review === true) {
      reviewReasons.push("POLICY_REQUIRES_HUMAN_REVIEW");
    }

    if (duplicateResult?.requires_human_review === true) {
      reviewReasons.push("POSSIBLE_DUPLICATES_REQUIRE_REVIEW");
    }

    const humanReviewRequired = reviewReasons.length > 0;

    // Step 8: Extract authoritative category policy flags
    const categoryPolicy = policyResult?.category || {};
    // Extract department and SLA from verified category policy.
    const responsibleDepartmentId =
      categoryPolicy.responsible_department_id || null;

    const slaDays =
      typeof categoryPolicy.sla_days === "number"
        ? categoryPolicy.sla_days
        : null;

    // Step 9: Persist AI analysis in MongoDB
    const grievance = await Grievance.findOne({
      grievance_id,
    });

    if (!grievance) {
      throw new Error(
        "Grievance draft not found during AI result persistence.",
      );
    }

    grievance.ai_summary = intakeResult.summary || null;

    grievance.sentiment = intakeResult.sentiment || "UNKNOWN";

    grievance.priority = intakeResult.urgency || "MEDIUM";

    grievance.clarification_required =
      intakeResult.clarification_required === true;

    grievance.clarification_question =
      intakeResult.clarification_question || null;

    grievance.category_id = classificationResult.category_id || null;

    grievance.subcategory = classificationResult.subcategory || null;

    // EXT-01: Apply active live policy & dynamic required fields
    let activePolicyMeta = { version: "V1", required_fields: [], field_definitions: [], evidence_mode: "standard", escalation_hours: { supervisor_hours: 24, senior_hours: 12 }, effective_department_id: null, effective_sla_days: null };
    let missingFields = [];
    if (classificationResult.category_id) {
      activePolicyMeta = await getActivePolicyFieldsForCategory(
        classificationResult.category_id,
        input.broad_location_taluka || ""
      );
      const ansCheck = validateAnswersForRule(
        activePolicyMeta.required_fields.join("|"),
        input.policy_answers || {},
        activePolicyMeta.field_definitions
      );
      missingFields = [...new Set([...ansCheck.missing, ...ansCheck.invalid])];
    }

    // Persist department and SLA policy decisions (live policy rule overrides master default).
    grievance.policy_version = activePolicyMeta.version || "V1";
    grievance.department_id = activePolicyMeta.effective_department_id || responsibleDepartmentId;
    grievance.assigned_department_id = activePolicyMeta.effective_department_id || responsibleDepartmentId;
    grievance.sla_days = activePolicyMeta.effective_sla_days || slaDays;
    grievance.evidence_mode = ["before_after", "officer_note"].includes(activePolicyMeta.evidence_mode)
      ? activePolicyMeta.evidence_mode
      : "standard";
    grievance.escalation_hours = activePolicyMeta.escalation_hours || { supervisor_hours: 24, senior_hours: 12 };
    grievance.policy_answers = input.policy_answers || {};
    grievance.missing_required_fields = missingFields;

    // EXT-02: Persist adversarial detection metadata
    grievance.adversarial_detected = injectionCheck.flagged;
    grievance.adversarial_flags = injectionCheck.flag_names;
    grievance.sanitized_complaint_text = injectionCheck.flagged ? safeComplaintText : null;

    // EXT-05: Track idempotency key & clarification prompt timestamp
    if (input.idempotency_key) {
      grievance.idempotency_key = input.idempotency_key;
    }
    if (input.draft_resume_token) {
      grievance.draft_resume_token = input.draft_resume_token;
    }
    if (intakeResult.clarification_required === true) {
      grievance.last_clarification_prompt_at = new Date();
    }

    grievance.category_confidence =
      typeof classificationResult.confidence === "number"
        ? classificationResult.confidence
        : 0;

    grievance.sensitive = categoryPolicy.sensitive === true;

    grievance.identity_hiding = categoryPolicy.identity_hiding === true;

    grievance.human_review_required = humanReviewRequired;

    grievance.human_review_reason = humanReviewRequired
      ? reviewReasons.join("|")
      : null;

    grievance.possible_duplicate_ids =
      duplicateResult?.possible_duplicate_ids || [];

    grievance.duplicate_review_status =
      duplicateResult?.requires_human_review === true
        ? "PENDING_REVIEW"
        : "NOT_CHECKED";

    // Citizen confirmation is still pending.
    // Never submit or assign a grievance here.
    grievance.citizen_confirmed = false;
    grievance.status = "DRAFT";

    // Persist grievance first, then update group membership atomically.
    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        await grievance.save({ session });

        if (
          duplicateResult?.requires_human_review === true &&
          Array.isArray(duplicateResult.possible_duplicate_ids) &&
          duplicateResult.possible_duplicate_ids.length > 0
        ) {
          const groupResult = await assignDuplicateGroup({
            grievance_id,
            possible_duplicate_ids: duplicateResult.possible_duplicate_ids,
            session,
          });

          if (groupResult.conflict === true) {
            grievance.duplicate_group_id = null;

            grievance.human_review_required = true;

            const existingReasons = (grievance.human_review_reason || "")
              .split("|")
              .map((reason) => reason.trim())
              .filter(Boolean);

            if (
              !existingReasons.includes("POSSIBLE_DUPLICATES_REQUIRE_REVIEW")
            ) {
              existingReasons.push("POSSIBLE_DUPLICATES_REQUIRE_REVIEW");
            }

            grievance.human_review_reason = existingReasons.join("|");
          } else {
            grievance.duplicate_group_id = groupResult.duplicate_group_id;
          }
        }
      });
    } finally {
      await session.endSession();
    }

    // Step 10: Return complete orchestration result
    return {
      grievance_id,
      trace_id,
      status: grievance.status,
      citizen_confirmed: grievance.citizen_confirmed,
      human_review_required: grievance.human_review_required,
      human_review_reason: grievance.human_review_reason,
      policy_version: grievance.policy_version,
      department_id: grievance.assigned_department_id,
      sla_days: grievance.sla_days,
      missing_required_fields: grievance.missing_required_fields,
      required_field_definitions: activePolicyMeta.field_definitions,
      evidence_mode: grievance.evidence_mode,
      adversarial_detected: grievance.adversarial_detected,
      adversarial_flags: grievance.adversarial_flags,
      draft_resume_token: grievance.draft_resume_token || null,

      intake: intakeResult,
      classification: classificationResult,
      policy: policyResult,
      rag: ragResult,
      duplicate_detection: duplicateResult,
    };
  } catch (error) {
    await createAuditLog({
      actor_type: "SYSTEM",
      action: "GRIEVANCE_ORCHESTRATION_FAILED",
      entity_type: "GRIEVANCE",
      entity_id: grievance_id,
      decision_summary: "Grievance draft processing failed during AI analysis.",
      action_status: "FAILED",
      error_message: error.message,
      trace_id,
    });

    throw error;
  }
};

const processGrievanceDraft = async (input) => {
  const tracing = await getLangfuseTracing();

  // Langfuse unavailable: preserve normal application execution.
  if (!tracing) {
    return processGrievanceDraftInternal(input);
  }

  return tracing.startActiveObservation(
    "NagrikAI Grievance Orchestration",
    async (rootSpan) => {
      rootSpan.update({
        input: {
          intake_channel: input.intake_channel || "WEB",
          language: input.language || "Other",
        },
      });

      const result = await processGrievanceDraftInternal(input);

      rootSpan.update({
        metadata: {
          grievance_trace_id: result.trace_id,
          grievance_id: result.grievance_id,
          human_review_required: result.human_review_required,
        },
        output: {
          status: result.status,
          citizen_confirmed: result.citizen_confirmed,
          human_review_required: result.human_review_required,
          category_id: result.classification?.category_id || null,
        },
      });

      return result;
    },
    { asType: "chain" },
  );
};

module.exports = {
  processGrievanceDraft,
};
