
const Grievance = require("../models/Grievance");
const WorkOrder = require("../models/WorkOrder");

const {
  evaluateGrievancePolicy,
} = require("../services/policyService");

const {
  resolveDepartment,
} = require("../services/routingService");

const {
  calculateSLA,
} = require("../services/slaService");

const {
  createAuditLog,
} = require("../services/auditService");

const {
  generateWorkOrderId,
} = require("../services/idGenerator");

const {
  getActivePolicyFieldsForCategory,
} = require("../services/livePolicyService");

const executeAutonomousAction = async ({
  grievance_id,
  trace_id = null,
}) => {
  if (
    typeof grievance_id !== "string" ||
    !grievance_id.trim()
  ) {
    throw new Error("A valid grievance ID is required.");
  }

  // Step 1: Retrieve the actual grievance.
  const grievance = await Grievance.findOne({
    grievance_id: grievance_id.trim(),
  });

  if (!grievance) {
    throw new Error("Grievance not found.");
  }

  // Step 2: Verify citizen confirmation.
  if (grievance.citizen_confirmed !== true) {
    throw new Error(
      "Action blocked: Citizen confirmation is required."
    );
  }

  // Step 3: Verify classification.
  if (
    !grievance.category_id ||
    typeof grievance.category_confidence !== "number"
  ) {
    throw new Error(
      "Action blocked: Verified classification is required."
    );
  }

  // Step 4: Only eligible submitted grievances can be assigned.
  if (
    !["SUBMITTED", "UNDER_REVIEW"].includes(
      grievance.status
    )
  ) {
    throw new Error(
      `Action blocked: Grievance status ${grievance.status} is not eligible for assignment.`
    );
  }

  if (grievance.human_review_required === true) {
    throw new Error(
      "Action blocked: Human review is still required."
    );
  }

  if (
    grievance.sensitive === true ||
    grievance.identity_hiding === true
  ) {
    throw new Error(
      "Action blocked: Protected grievances require restricted handling."
    );
  }

  // Step 5: Re-evaluate the authoritative category policy.
  const policy = await evaluateGrievancePolicy({
    category_id: grievance.category_id,
    confidence: grievance.category_confidence,
  });

  if (
    policy.allowed !== true ||
    policy.requires_human_review === true
  ) {
    throw new Error(
      `Action blocked by policy: ${policy.reason}`
    );
  }

  if (
    !policy.category ||
    policy.category.sensitive ||
    policy.category.identity_hiding
  ) {
    throw new Error(
      "Action blocked: Category policy requires protected handling."
    );
  }

  // Step 6: Prevent duplicate work-order creation.
  const existingWorkOrder = await WorkOrder.findOne({
    grievance_id: grievance.grievance_id,
  });

  if (existingWorkOrder) {
    throw new Error(
      `A work order already exists: ${existingWorkOrder.work_order_id}`
    );
  }

  // Step 7: Resolve the responsible department (respecting live policy local_rules overrides).
  const livePolicyMeta = await getActivePolicyFieldsForCategory(
    grievance.category_id,
    grievance.broad_location_taluka || ""
  );

  const effectiveCategory = {
    ...policy.category,
    responsible_department_id:
      livePolicyMeta.effective_department_id ||
      grievance.assigned_department_id ||
      policy.category.responsible_department_id,
    sla_days:
      livePolicyMeta.effective_sla_days ||
      grievance.sla_days ||
      policy.category.sla_days,
  };

  const department = await resolveDepartment(effectiveCategory);

  // Step 8: Calculate the effective SLA from original submission time.
  const submissionDate =
    grievance.createdAt || new Date();

  const sla = calculateSLA(
    submissionDate,
    effectiveCategory.sla_days
  );

  // Step 9: Create a mock work order.
  const workOrder = await WorkOrder.create({
    work_order_id: generateWorkOrderId(),
    grievance_id: grievance.grievance_id,
    department_id: department.department_id,
    department_name: department.department_name,
    assigned_officer: null,
    task_description:
      `Review and address the citizen grievance: ${policy.category.category} - ${policy.category.subcategory}.`,
    priority: grievance.priority,
    status: "CREATED",
    due_date: sla.sla_deadline,
    is_mock: true,
  });

  
const originalGrievanceState = {
  assigned_department_id: grievance.assigned_department_id,
  assigned_officer: grievance.assigned_officer,
  sla_days: grievance.sla_days,
  sla_deadline: grievance.sla_deadline,
  status: grievance.status,
};

try {
  grievance.assigned_department_id = department.department_id;
  grievance.assigned_officer = null;
  grievance.sla_days = sla.sla_days;
  grievance.sla_deadline = sla.sla_deadline;
  grievance.status = "ASSIGNED";

  await grievance.save();

  await createAuditLog({
    actor_type: "AI_AGENT",
    action: "MOCK_WORK_ORDER_CREATED",
    entity_type: "WORK_ORDER",
    entity_id: workOrder.work_order_id,
    agent_name: "AutonomousActionAgent",
    tool_name: "createMockWorkOrder",
    policy_rule: "CATEGORY_POLICY_AND_HUMAN_REVIEW_CHECK",
    policy_result: "PASSED",
    decision_summary:
      "A mock work order was created after citizen confirmation, classification and policy verification. No external department was contacted.",
    trace_id,
    metadata: {
      grievance_id: grievance.grievance_id,
      department_id: department.department_id,
      work_order_id: workOrder.work_order_id,
      sla_deadline: sla.sla_deadline,
      is_mock: true,
    },
  });
} catch (error) {
  console.error("⚠️ Autonomous action failed. Starting rollback...");

  try {
    Object.assign(grievance, originalGrievanceState);
    await grievance.save();
    console.log("✅ Grievance state restored.");
  } catch (rollbackError) {
    console.error("❌ Grievance rollback failed:", rollbackError);
  }

  try {
    await WorkOrder.deleteOne({ _id: workOrder._id });
    console.log("✅ Mock Work Order rollback completed.");
  } catch (rollbackError) {
    console.error("❌ Work Order rollback failed:", rollbackError);
  }

  throw error;
}


  return {
    success: true,
    grievance_id: grievance.grievance_id,
    work_order_id: workOrder.work_order_id,
    department: {
      department_id: department.department_id,
      department_name: department.department_name,
    },
    grievance_status: grievance.status,
    work_order_status: workOrder.status,
    sla_days: sla.sla_days,
    sla_deadline: sla.sla_deadline,
    is_mock: true,
    external_department_contacted: false,
    agent_name: "AutonomousActionAgent",
  };
};

module.exports = {
  executeAutonomousAction,
};
