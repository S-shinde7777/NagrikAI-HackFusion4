const mongoose = require("mongoose");
const Grievance = require("../models/Grievance");
const { createAuditLog } = require("../services/auditService");

// GET: List pending duplicate groups for Admin
const listDuplicateGroups = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, parseInt(req.query.limit, 10) || 10),
    );

    const [groups, totalResult] = await Promise.all([
      Grievance.aggregate([
        {
          $match: {
            duplicate_group_id: { $ne: null },
            duplicate_review_status: "PENDING_REVIEW",
          },
        },
        {
          $group: {
            _id: "$duplicate_group_id",
            latest_created_at: { $max: "$createdAt" },
          },
        },
        { $sort: { latest_created_at: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
      ]),

      Grievance.aggregate([
        {
          $match: {
            duplicate_group_id: { $ne: null },
            duplicate_review_status: "PENDING_REVIEW",
          },
        },
        {
          $group: {
            _id: "$duplicate_group_id",
          },
        },
        { $count: "total" },
      ]),
    ]);

    const total = totalResult[0]?.total || 0;

    const duplicateGroups = await Promise.all(
      groups.map(async (group) => {
        const members = await Grievance.find({
          duplicate_group_id: group._id,
        })
          .select(
            "grievance_id category_id status broad_location_taluka broad_location_locality createdAt duplicate_review_status sensitive identity_hiding",
          )
          .sort({ createdAt: 1 })
          .lean();

        return {
          duplicate_group_id: group._id,
          member_count: members.length,
          members,
        };
      }),
    );

    return res.status(200).json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
      groups: duplicateGroups,
    });
  } catch (error) {
    console.error("List duplicate groups error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch duplicate groups.",
    });
  }
};

// PATCH: Admin confirms or rejects a duplicate group
const reviewDuplicateGroup = async (req, res) => {
  const { groupId } = req.params;
  const { decision, review_note } = req.body;

  if (!["CONFIRMED", "REJECTED"].includes(decision)) {
    return res.status(400).json({
      success: false,
      message: "Decision must be CONFIRMED or REJECTED.",
    });
  }

  if (
    review_note !== undefined &&
    (typeof review_note !== "string" || review_note.length > 500)
  ) {
    return res.status(400).json({
      success: false,
      message: "Review note must be a string of maximum 500 characters.",
    });
  }

  const session = await mongoose.startSession();

  try {
    let reviewedCount = 0;
    let memberIds = [];

    await session.withTransaction(async () => {
      const members = await Grievance.find({
        duplicate_group_id: groupId,
      }).session(session);

      if (members.length === 0) {
        const error = new Error("Duplicate group not found.");
        error.statusCode = 404;
        throw error;
      }

      // Every member must still be awaiting admin review.
      if (
        members.some(
          (member) => member.duplicate_review_status !== "PENDING_REVIEW",
        )
      ) {
        const error = new Error(
          "Duplicate group is already reviewed or has inconsistent status.",
        );
        error.statusCode = 409;
        throw error;
      }

      memberIds = members.map((member) => member.grievance_id);

      for (const member of members) {
        const existingReasons = (member.human_review_reason || "")
          .split("|")
          .map((reason) => reason.trim())
          .filter(
            (reason) =>
              reason && reason !== "POSSIBLE_DUPLICATES_REQUIRE_REVIEW",
          );

        member.duplicate_review_status = decision;
        member.human_review_required =
          existingReasons.length > 0 ||
          member.sensitive === true ||
          member.identity_hiding === true;

        member.human_review_reason =
          existingReasons.length > 0
            ? [...new Set(existingReasons)].join("|")
            : null;

        await member.save({ session });
      }

      reviewedCount = members.length;

      await createAuditLog({
        actor_type: "ADMIN",
        actor_id: req.user.id.toString(),
        action:
          decision === "CONFIRMED"
            ? "DUPLICATE_GROUP_CONFIRMED"
            : "DUPLICATE_GROUP_REJECTED",
        entity_type: "DUPLICATE_GROUP",
        entity_id: groupId,
        decision_summary:
          decision === "CONFIRMED"
            ? "Admin confirmed the duplicate grievance group."
            : "Admin rejected the duplicate grievance group.",
        metadata: {
          member_grievance_ids: memberIds,
          member_count: reviewedCount,
          review_note: review_note?.trim() || null,
        },
        session,
      });
    });

    return res.status(200).json({
      success: true,
      message:
        decision === "CONFIRMED"
          ? "Duplicate group confirmed successfully."
          : "Duplicate group rejected successfully.",
      duplicate_group_id: groupId,
      decision,
      reviewed_count: reviewedCount,
      member_grievance_ids: memberIds,
    });
  } catch (error) {
    console.error("Review duplicate group error:", error);

    if (error.statusCode === 404 || error.statusCode === 409) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to review duplicate group.",
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  listDuplicateGroups,
  reviewDuplicateGroup,
};
