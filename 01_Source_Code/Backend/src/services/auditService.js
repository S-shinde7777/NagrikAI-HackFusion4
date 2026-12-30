
const AuditLog = require("../models/AuditLog");

const createAuditLog = async ({
  actor_type,
  actor_id = null,
  action,
  entity_type,
  entity_id = null,
  agent_name = null,
  tool_name = null,
  model_name = null,
  confidence = null,
  policy_rule = null,
  policy_result = "NOT_APPLICABLE",
  decision_summary,
  action_status = "SUCCESS",
  error_message = null,
  trace_id = null,
  metadata = {},
  session = null,
}) => {
  const auditRecord = new AuditLog({
    actor_type,
    actor_id,
    action,
    entity_type,
    entity_id,
    agent_name,
    tool_name,
    model_name,
    confidence,
    policy_rule,
    policy_result,
    decision_summary,
    action_status,
    error_message,
    trace_id,
    metadata,
  });

  await auditRecord.save(session ? { session } : {});

  return auditRecord;
};

module.exports = { createAuditLog };
