const mongoose = require("mongoose");

const Grievance = require("../models/Grievance");
const { generateTraceId } = require("./idGenerator");

const { analyzeComplaint } = require("../agents/intakeAgent");
const { classifyComplaint } = require("../agents/classificationAgent");
const { analyzeWithRAG } = require("../agents/ragAgent");
const { detectDuplicates } = require("../agents/duplicateAgent");
const { runPolicySafetyAgent } = require("../agents/policySafetyAgent");

const { createAuditLog } = require("./auditService");
const { assignDuplicateGroup } = require("./duplicateGroupService");

const reprocessClarifiedGrievance = async (
  grievance,
  clarificationResponse,
) => {
  if (!grievance?.grievance_id) {
    throw new Error("A valid grievance is required.");
  }

  if (
    typeof clarificationResponse !== "string" ||
    clarificationResponse.trim().length < 3 ||
    clarificationResponse.trim().length > 2000
  ) {
    throw new Error("A valid clarification response is required.");
  }

  const trace_id = generateTraceId();
  const response = clarificationResponse.trim();

  const combinedComplaint = `
ORIGINAL CITIZEN COMPLAINT:
${grievance.complaint_text}

CITIZEN'S CLARIFICATION:
${response}
`.trim();

  let policyResult = null;

  try {
    // Step 1: Run AI agents before modifying the database.
    const intakeResult = await analyzeComplaint(combinedComplaint);

    const classificationResult = await classifyComplaint(combinedComplaint);

    if (classificationResult.category_id) {
      policyResult = await runPolicySafetyAgent({
        category_id: classificationResult.category_id,
        confidence: classificationResult.confidence,
        grievance_id: grievance.grievance_id,
        trace_id,
      });
    }

    // Step 2: Run additional agents only when permitted.
    const canRunFurtherAnalysis =
      Boolean(classificationResult.category_id) &&
      classificationResult.needs_human_review !== true &&
      intakeResult.clarification_required !== true &&
      policyResult?.allowed === true &&
      policyResult?.requires_human_review !== true;

    let ragResult = null;
    let duplicateResult = null;

    if (canRunFurtherAnalysis) {
      ragResult = await analyzeWithRAG(combinedComplaint);

      duplicateResult = await detectDuplicates({
        complaint_text: combinedComplaint,
        category_id: classificationResult.category_id,
        broad_location_taluka: grievance.broad_location_taluka,
        broad_location_locality: grievance.broad_location_locality,
        exclude_grievance_id: grievance.grievance_id,
      });
    }

    // Step 3: Calculate review requirements.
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
    const categoryPolicy = policyResult?.category || {};

    // Step 4: Atomically update grievance and success audit.
    const session = await mongoose.startSession();

    let updatedGrievance = null;

    try {
      await session.withTransaction(async () => {
        const currentGrievance = await Grievance.findOne({
          grievance_id: grievance.grievance_id,
        }).session(session);

        if (!currentGrievance) {
          throw new Error("Grievance not found.");
        }

        if (
          currentGrievance.status !== "DRAFT" ||
          currentGrievance.citizen_confirmed ||
          !currentGrievance.clarification_required
        ) {
          throw new Error("Grievance is no longer awaiting clarification.");
        }

        if (currentGrievance.clarification_attempts >= 3) {
          throw new Error("Maximum clarification attempts reached.");
        }

        currentGrievance.clarification_response = response;
        currentGrievance.clarification_submitted_at = new Date();
        currentGrievance.clarification_attempts += 1;

        currentGrievance.ai_summary = intakeResult.summary || null;
        currentGrievance.sentiment = intakeResult.sentiment || "UNKNOWN";
        currentGrievance.priority = intakeResult.urgency || "MEDIUM";

        currentGrievance.clarification_required =
          intakeResult.clarification_required === true;

        currentGrievance.clarification_question =
          intakeResult.clarification_question || null;

        currentGrievance.category_id = classificationResult.category_id || null;

        currentGrievance.subcategory = classificationResult.subcategory || null;

        currentGrievance.category_confidence =
          typeof classificationResult.confidence === "number"
            ? classificationResult.confidence
            : 0;

        currentGrievance.sensitive = categoryPolicy.sensitive === true;

        currentGrievance.identity_hiding =
          categoryPolicy.identity_hiding === true;

        // Update duplicate state without silently clearing an existing group.
        const hasNewDuplicateReview =
          duplicateResult?.requires_human_review === true &&
          Array.isArray(duplicateResult.possible_duplicate_ids) &&
          duplicateResult.possible_duplicate_ids.length > 0;

        const existingGroupIsFinalized =
          Boolean(currentGrievance.duplicate_group_id) &&
          ["CONFIRMED", "REJECTED"].includes(
            currentGrievance.duplicate_review_status,
          );

        if (hasNewDuplicateReview && !existingGroupIsFinalized) {
          currentGrievance.possible_duplicate_ids =
            duplicateResult.possible_duplicate_ids;

          currentGrievance.duplicate_review_status = "PENDING_REVIEW";
        } else if (
          !hasNewDuplicateReview &&
          !currentGrievance.duplicate_group_id
        ) {
          currentGrievance.possible_duplicate_ids = [];
          currentGrievance.duplicate_review_status = "NOT_CHECKED";
        }

        // Preserve an existing pending duplicate review.
        const existingDuplicateReviewPending =
          Boolean(currentGrievance.duplicate_group_id) &&
          currentGrievance.duplicate_review_status === "PENDING_REVIEW";

        if (
          existingDuplicateReviewPending &&
          !reviewReasons.includes("POSSIBLE_DUPLICATES_REQUIRE_REVIEW")
        ) {
          reviewReasons.push("POSSIBLE_DUPLICATES_REQUIRE_REVIEW");
        }

        // Recalculate review state after duplicate-state handling.
        currentGrievance.human_review_required = reviewReasons.length > 0;

        currentGrievance.human_review_reason =
          reviewReasons.length > 0
            ? [...new Set(reviewReasons)].join("|")
            : null;

        // Citizen must confirm the updated draft again.
        currentGrievance.citizen_confirmed = false;
        currentGrievance.status = "DRAFT";

        await currentGrievance.save({ session });

        let duplicateGroupId = currentGrievance.duplicate_group_id;

        if (
          duplicateResult?.requires_human_review === true &&
          Array.isArray(duplicateResult.possible_duplicate_ids) &&
          duplicateResult.possible_duplicate_ids.length > 0
        ) {
          const groupResult = await assignDuplicateGroup({
            grievance_id: currentGrievance.grievance_id,
            possible_duplicate_ids: duplicateResult.possible_duplicate_ids,
            session,
          });

          if (groupResult.conflict === true) {
            // Preserve any existing admin-reviewed group.
            duplicateGroupId = currentGrievance.duplicate_group_id || null;
          } else {
            duplicateGroupId = groupResult.duplicate_group_id;
            currentGrievance.duplicate_group_id = duplicateGroupId;
          }
        }

        await createAuditLog({
          actor_type: "AI_AGENT",
          action: "GRIEVANCE_CLARIFICATION_REPROCESSED",
          entity_type: "GRIEVANCE",
          entity_id: currentGrievance.grievance_id,
          agent_name: "GrievanceClarificationOrchestrator",
          trace_id,
          policy_result: policyResult?.policy_result || "NOT_APPLICABLE",
          decision_summary:
            "The existing grievance was reprocessed using the citizen's clarification. Citizen confirmation is required again.",
          action_status: "SUCCESS",
          metadata: {
            clarification_attempts: currentGrievance.clarification_attempts,
            category_id: currentGrievance.category_id,
            human_review_required: currentGrievance.human_review_required,
            rag_executed: Boolean(ragResult),
            duplicate_detection_executed: Boolean(duplicateResult),
            duplicate_group_id: duplicateGroupId,
          },
          session,
        });

        updatedGrievance = currentGrievance;
      });
    } finally {
      await session.endSession();
    }

    return {
      grievance: updatedGrievance,
      grievance_id: updatedGrievance.grievance_id,
      trace_id,
      status: updatedGrievance.status,
      citizen_confirmed: updatedGrievance.citizen_confirmed,
      human_review_required: updatedGrievance.human_review_required,
      human_review_reason: updatedGrievance.human_review_reason,
      intake: intakeResult,
      classification: classificationResult,
      policy: policyResult,
      rag: ragResult,
      duplicate_detection: duplicateResult,
    };
  } catch (error) {
    try {
      await createAuditLog({
        actor_type: "SYSTEM",
        action: "GRIEVANCE_CLARIFICATION_REPROCESSING_FAILED",
        entity_type: "GRIEVANCE",
        entity_id: grievance.grievance_id,
        agent_name: "GrievanceClarificationOrchestrator",
        trace_id,
        policy_result: policyResult?.policy_result || "NOT_APPLICABLE",
        decision_summary: "AI reprocessing of a clarified grievance failed.",
        action_status: "FAILED",
        error_message: error.message,
      });
    } catch (auditError) {
      console.error(
        "Clarification failure audit could not be saved:",
        auditError.message,
      );
    }

    throw error;
  }
};

module.exports = {
  reprocessClarifiedGrievance,
};
