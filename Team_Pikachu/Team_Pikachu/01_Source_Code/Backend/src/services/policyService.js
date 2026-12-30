
const Category = require("../models/Category");

const evaluateGrievancePolicy = async ({
  category_id,
  confidence = 0,
}) => {
  const category = await Category.findOne({ category_id });

  if (!category) {
    return {
      allowed: false,
      requires_human_review: true,
      reason: "CATEGORY_NOT_FOUND",
      message: "Category could not be verified against the master dataset.",
      category: null,
    };
  }

  const sensitive = category.sensitive === true;
  const identityHiding = category.identity_hiding === true;
  const lowConfidence = confidence < 0.75;

  const reasons = [];

  if (sensitive) {
    reasons.push("SENSITIVE_CATEGORY");
  }

  if (identityHiding) {
    reasons.push("IDENTITY_PROTECTION_REQUIRED");
  }

  if (lowConfidence) {
    reasons.push("LOW_CLASSIFICATION_CONFIDENCE");
  }

  const requiresHumanReview = reasons.length > 0;

  const autoResolutionAllowed =
    category.auto_resolution_allowed === true &&
    !sensitive &&
    !identityHiding &&
    !lowConfidence;

  return {
    allowed: true,
    requires_human_review: requiresHumanReview,
    auto_resolution_allowed: autoResolutionAllowed,
    reason: requiresHumanReview ? reasons.join(", ") : "POLICY_PASSED",
    message: requiresHumanReview
      ? "Human review is required before proceeding."
      : "Category policy checks passed.",
    category: {
      category_id: category.category_id,
      category: category.category,
      subcategory: category.subcategory,
      responsible_department_id:
        category.responsible_department_id,
      sla_days: category.sla_days,
      sensitive,
      identity_hiding: identityHiding,
      auto_resolution_allowed:
        category.auto_resolution_allowed,
    },
  };
};

module.exports = {
  evaluateGrievancePolicy,
};
