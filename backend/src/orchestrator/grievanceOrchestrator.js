
const Grievance = require("../models/Grievance");

const { createGrievanceDraft } = require("../services/grievanceService");

const { analyzeComplaint } = require("../agents/intakeAgent");
const { classifyComplaint } = require("../agents/classificationAgent");
const { analyzeWithRAG } = require("../agents/ragAgent");
const { detectDuplicates } = require("../agents/duplicateAgent");
const { runPolicySafetyAgent } = require("../agents/policySafetyAgent");

const { createAuditLog } = require("../services/auditService");


const processGrievanceDraft = async (input) => {
  const draft = await createGrievanceDraft(input);

  const { grievance_id, trace_id } = draft;

  try {
    // Step 1: Intake Agent
    const intakeResult = await analyzeComplaint(
      input.complaint_text
    );

    // Step 2: Classification Agent
    const classificationResult = await classifyComplaint(
      input.complaint_text
    );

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
      ragResult = await analyzeWithRAG(
        input.complaint_text
      );

      // Step 6: Duplicate Detection Agent
      duplicateResult = await detectDuplicates({
        complaint_text: input.complaint_text,
        category_id: classificationResult.category_id,
        broad_location_taluka: input.broad_location_taluka,
        broad_location_locality: input.broad_location_locality,
        exclude_grievance_id: grievance_id,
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

    // Step 9: Persist AI analysis in MongoDB
    const grievance = await Grievance.findOne({
      grievance_id,
    });

    if (!grievance) {
      throw new Error(
        "Grievance draft not found during AI result persistence."
      );
    }

    grievance.ai_summary = intakeResult.summary || null;

    grievance.sentiment = intakeResult.sentiment || "UNKNOWN";

    grievance.priority = intakeResult.urgency || "MEDIUM";

    grievance.clarification_required =
      intakeResult.clarification_required === true;

    grievance.clarification_question =
      intakeResult.clarification_question || null;

    grievance.category_id =
      classificationResult.category_id || null;

    grievance.subcategory =
      classificationResult.subcategory || null;

    grievance.category_confidence =
      typeof classificationResult.confidence === "number"
        ? classificationResult.confidence
        : 0;

    grievance.sensitive =
      categoryPolicy.sensitive === true;

    grievance.identity_hiding =
      categoryPolicy.identity_hiding === true;

    grievance.human_review_required =
      humanReviewRequired;

    grievance.human_review_reason =
      humanReviewRequired
        ? reviewReasons.join("|")
        : null;

    grievance.possible_duplicate_ids =
      duplicateResult?.possible_duplicate_ids || [];

    grievance.duplicate_review_status =
      duplicateResult?.requires_human_review === true
        ? "PENDING_REVIEW"
        : "NOT_CHECKED";

    // Safety: citizen confirmation is still pending.
    // Never submit or assign a grievance here.
    grievance.citizen_confirmed = false;
    grievance.status = "DRAFT";

    await grievance.save();

    // Step 10: Return complete orchestration result
    return {
      grievance_id,
      trace_id,
      status: grievance.status,
      citizen_confirmed: grievance.citizen_confirmed,
      human_review_required: grievance.human_review_required,
      human_review_reason: grievance.human_review_reason,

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
      decision_summary:
        "Grievance draft processing failed during AI analysis.",
      action_status: "FAILED",
      error_message: error.message,
      trace_id,
    });

    throw error;
  }
};


module.exports = {
  processGrievanceDraft,
};
