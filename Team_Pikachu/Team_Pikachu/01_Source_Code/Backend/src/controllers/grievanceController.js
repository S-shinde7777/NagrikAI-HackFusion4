
const Grievance = require("../models/Grievance");
const AuditLog = require("../models/AuditLog");
const { executeAutonomousAction } = require("../agents/autonomousActionAgent");

const {
  evaluateGrievancePolicy,
} = require("../services/policyService");

const {
  createAuditLog,
} = require("../services/auditService");

const confirmGrievance = async (req, res) => {
  try {
    const { grievance_id } = req.params;

    // Step 1: Find grievance
    const grievance = await Grievance.findOne({
      grievance_id,
    });

    if (!grievance) {
      return res.status(404).json({
        success: false,
        message: "Grievance not found.",
      });
    }

    // Step 2: Verify current state
    if (
      grievance.status !== "DRAFT" ||
      grievance.citizen_confirmed === true
    ) {
      return res.status(409).json({
        success: false,
        message: "This grievance cannot be confirmed in its current state.",
      });
    }

    // Step 3: Clarification check
    if (grievance.clarification_required === true) {
      return res.status(409).json({
        success: false,
        message: "Please provide the requested clarification before confirmation.",
        clarification_question:
          grievance.clarification_question,
      });
    }

    // Step 4: Category verification
    if (!grievance.category_id) {
      return res.status(422).json({
        success: false,
        message: "Grievance category is not verified yet.",
      });
    }

    // Step 5: Re-evaluate authoritative policy
    const policyResult = await evaluateGrievancePolicy({
      category_id: grievance.category_id,
      confidence: grievance.category_confidence,
    });

    if (!policyResult.allowed) {
      return res.status(422).json({
        success: false,
        message: "Grievance failed policy verification.",
        policy_reason: policyResult.reason,
      });
    }

    // Step 6: Determine human review requirement
    const duplicateReviewRequired =
      grievance.duplicate_review_status === "PENDING_REVIEW" ||
      (grievance.possible_duplicate_ids || []).length > 0;

    const humanReviewRequired =
      grievance.human_review_required === true ||
      policyResult.requires_human_review === true ||
      duplicateReviewRequired;

    
    // Step 7: Capture original state before modification
    const originalState = grievance.toObject();

    try {
      // Step 8: Persist citizen confirmation
      grievance.citizen_confirmed = true;

      grievance.sensitive =
        policyResult.category.sensitive;

      grievance.identity_hiding =
        policyResult.category.identity_hiding;

      grievance.human_review_required =
        humanReviewRequired;

      if (humanReviewRequired) {
        grievance.status = "UNDER_REVIEW";
      } else {
        grievance.status = "SUBMITTED";
      }

      await grievance.save();

      // Step 9: Audit confirmation
      await createAuditLog({
        actor_type: "CITIZEN",
        action: "CITIZEN_CONFIRMED_GRIEVANCE",
        entity_type: "GRIEVANCE",
        entity_id: grievance.grievance_id,
        agent_name: "CitizenConfirmationController",
        policy_rule: policyResult.reason,
        policy_result: humanReviewRequired
          ? "HUMAN_REVIEW"
          : "PASSED",
        decision_summary: humanReviewRequired
          ? "Citizen confirmed the grievance. Human review is required before further action."
          : "Citizen confirmed the grievance after policy verification.",
        action_status: "SUCCESS",
      });

    } catch (operationError) {
      // Step 10: Restore original database state
      try {
        const currentGrievance = await Grievance.findOne({
          grievance_id,
        });

        if (currentGrievance) {
          const originalFields = { ...originalState };

          delete originalFields._id;
          delete originalFields.__v;
          delete originalFields.createdAt;
          delete originalFields.updatedAt;

          currentGrievance.set(originalFields);

          await currentGrievance.save();

          console.log(
            "✅ Grievance confirmation rollback completed."
          );
        }
      } catch (rollbackError) {
        console.error(
          "CRITICAL: Grievance rollback failed:",
          rollbackError
        );
      }

      throw operationError;
    }



    // Step 11: Execute autonomous action only after successful citizen confirmation.
    let autonomousActionResult = null;
    let autonomousActionStatus = humanReviewRequired ? "NOT_REQUIRED" : "FAILED";
    let autonomousActionError = null;

    if (!humanReviewRequired) {
      try {
        const draftAudit = await AuditLog.findOne({
          entity_type: "GRIEVANCE",
          entity_id: grievance.grievance_id,
          action: "GRIEVANCE_DRAFT_CREATED",
        }).sort({ createdAt: 1 }).select("trace_id");

        autonomousActionResult = await executeAutonomousAction({
          grievance_id: grievance.grievance_id,
          trace_id: draftAudit?.trace_id || null,
        });

        autonomousActionStatus =
          autonomousActionResult?.success === true ? "SUCCESS" : "FAILED";
      } catch (autonomousError) {
        console.error(
          "Autonomous action execution failed after citizen confirmation:",
          autonomousError
        );

        // Citizen confirmation remains valid; do not roll it back.
        autonomousActionStatus = "FAILED";
        autonomousActionError = autonomousError.message;

        try {
          await createAuditLog({
            actor_type: "SYSTEM",
            action: "AUTONOMOUS_ACTION_FAILED",
            entity_type: "GRIEVANCE",
            entity_id: grievance.grievance_id,
            agent_name: "AutonomousActionAgent",
            decision_summary:
              "Citizen confirmed the grievance, but automatic WorkOrder creation failed.",
            action_status: "FAILED",
            error_message: autonomousError.message,
          });
        } catch (auditErr) {
          console.error("Failed to audit autonomous action failure:", auditErr.message);
        }
      }
    }

    const updatedStatus =
      autonomousActionResult?.grievance_status || grievance.status;

    const responseMessage = humanReviewRequired
      ? "Grievance confirmed and forwarded for human review."
      : autonomousActionStatus === "SUCCESS"
        ? "Grievance confirmed and assigned to department successfully."
        : "Grievance confirmed, but automatic WorkOrder creation failed. An administrator will review assignment.";

    return res.status(200).json({
      success: true,
      message: responseMessage,
      data: {
        grievance_id: grievance.grievance_id,
        citizen_confirmed: grievance.citizen_confirmed,
        status: updatedStatus,
        human_review_required: grievance.human_review_required,
        autonomous_action_status: autonomousActionStatus,
        autonomous_action_error: autonomousActionError,
        work_order_id: autonomousActionResult?.work_order_id || null,
        department_id:
          autonomousActionResult?.department?.department_id ||
          grievance.assigned_department_id ||
          null,
        department_name:
          autonomousActionResult?.department?.department_name || null,
        sla_deadline:
          autonomousActionResult?.sla_deadline ||
          grievance.sla_deadline ||
          null,
      },
    });

  } catch (error) {
    console.error("Grievance confirmation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to confirm grievance.",
    });
  }
};

module.exports = {
  confirmGrievance,
};
