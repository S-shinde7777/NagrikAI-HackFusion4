const crypto = require("crypto");
const Grievance = require("../models/Grievance");

const generateDuplicateGroupId = () => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const randomPart = crypto.randomBytes(4).toString("hex").toUpperCase();

  return `DUP-${timestamp}-${randomPart}`;
};

const assignDuplicateGroup = async ({
  grievance_id,
  possible_duplicate_ids,
  session,
}) => {
  if (!session) {
    throw new Error("A MongoDB session is required for duplicate grouping.");
  }

  if (
    typeof grievance_id !== "string" ||
    !grievance_id.trim() ||
    !Array.isArray(possible_duplicate_ids)
  ) {
    throw new Error("Invalid duplicate group input.");
  }

  const memberIds = [
    ...new Set(
      [grievance_id, ...possible_duplicate_ids].filter(
        (id) => typeof id === "string" && id.trim(),
      ),
    ),
  ];

  if (memberIds.length < 2) {
    return {
      duplicate_group_id: null,
      member_ids: memberIds,
      grouped: false,
    };
  }

  const members = await Grievance.find({
    grievance_id: { $in: memberIds },
  })
    .select("grievance_id duplicate_group_id duplicate_review_status")
    .session(session);

  const foundIds = new Set(members.map((item) => item.grievance_id));

  if (memberIds.some((id) => !foundIds.has(id))) {
    throw new Error("One or more duplicate grievance records were not found.");
  }

  const existingGroupIds = [
    ...new Set(members.map((item) => item.duplicate_group_id).filter(Boolean)),
  ];

  // Avoid silently merging multiple existing groups.
  if (existingGroupIds.length > 1) {
    return {
      duplicate_group_id: null,
      member_ids: memberIds,
      grouped: false,
      conflict: true,
      conflict_reason: "MULTIPLE_EXISTING_GROUPS",
    };
  }

  const existingGroupId = existingGroupIds[0] || null;

  let existingGroupMembers = [];

  if (existingGroupId) {
    existingGroupMembers = await Grievance.find({
      duplicate_group_id: existingGroupId,
    })
      .select("grievance_id duplicate_review_status")
      .session(session);

    const groupStatuses = [
      ...new Set(
        existingGroupMembers
          .map((item) => item.duplicate_review_status)
          .filter(Boolean),
      ),
    ];

    // Final admin decisions must never be silently reopened.
    if (
      groupStatuses.some(
        (status) => status === "CONFIRMED" || status === "REJECTED",
      )
    ) {
      return {
        duplicate_group_id: null,
        member_ids: memberIds,
        grouped: false,
        conflict: true,
        conflict_reason: "EXISTING_GROUP_ALREADY_REVIEWED",
      };
    }

    if (groupStatuses.some((status) => status !== "PENDING_REVIEW")) {
      return {
        duplicate_group_id: null,
        member_ids: memberIds,
        grouped: false,
        conflict: true,
        conflict_reason: "INCONSISTENT_GROUP_REVIEW_STATUS",
      };
    }
  }

  const canonicalGroupId = existingGroupId || generateDuplicateGroupId();

  const allMemberIds = new Set(memberIds);

  existingGroupMembers.forEach((item) => {
    allMemberIds.add(item.grievance_id);
  });

  const finalMemberIds = [...allMemberIds];

  for (const memberId of finalMemberIds) {
    const member = await Grievance.findOne({
      grievance_id: memberId,
    })
      .select("human_review_reason")
      .session(session);

    if (!member) {
      throw new Error(`Grievance not found: ${memberId}`);
    }

    const existingReasons = (member.human_review_reason || "")
      .split("|")
      .map((reason) => reason.trim())
      .filter(Boolean);

    if (!existingReasons.includes("POSSIBLE_DUPLICATES_REQUIRE_REVIEW")) {
      existingReasons.push("POSSIBLE_DUPLICATES_REQUIRE_REVIEW");
    }

    await Grievance.updateOne(
      { grievance_id: memberId },
      {
        $set: {
          duplicate_group_id: canonicalGroupId,
          duplicate_review_status: "PENDING_REVIEW",
          human_review_required: true,
          human_review_reason: existingReasons.join("|"),
        },
      },
      { session },
    );
  }

  // Maintain symmetric relationships without self-references.
  const operations = finalMemberIds.map((memberId) => ({
    updateOne: {
      filter: { grievance_id: memberId },
      update: {
        $addToSet: {
          possible_duplicate_ids: {
            $each: finalMemberIds.filter((id) => id !== memberId),
          },
        },
      },
    },
  }));

  await Grievance.bulkWrite(operations, { session });

  return {
    duplicate_group_id: canonicalGroupId,
    member_ids: finalMemberIds,
    grouped: true,
  };
};

module.exports = {
  assignDuplicateGroup,
};
