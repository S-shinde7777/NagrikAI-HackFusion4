const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Grievance = require("../models/Grievance");
const PolicySnapshot = require("../models/PolicySnapshot");
const DepartmentTask = require("../models/DepartmentTask");
const FieldEvidence = require("../models/FieldEvidence");
const HotspotRecommendation = require("../models/HotspotRecommendation");
const AuditLog = require("../models/AuditLog");
const { createAuditLog } = require("../services/auditService");
const {
  parseCsvText,
  validatePolicyBundle,
  validateAnswersForRule,
  activatePolicySnapshot,
  loadPolicyFolderFromDisk,
  getActivePolicyFieldsForCategory,
} = require("../services/livePolicyService");
const { maskPII } = require("../services/promptInjectionGaurd");
const {
  evaluateTaskDependencies,
  detectHandoffLoop,
  verifyFieldEvidence,
  evaluateCitizenSilence,
  classifyHotspotPattern,
  computeNextEscalation,
} = require("../services/extensionServices");

const POLICY_BASE_DIR = path.resolve(__dirname, "../../../data/policy_updates");
const EVIDENCE_UPLOAD_DIR = path.resolve(__dirname, "../../uploads/evidence");

if (!fs.existsSync(EVIDENCE_UPLOAD_DIR)) {
  fs.mkdirSync(EVIDENCE_UPLOAD_DIR, { recursive: true });
}

const makeId = (prefix) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

// ============================================================
// EXT-01: LIVE POLICY AND SCHEMA CHANGES
// ============================================================

const listPolicySnapshots = async (req, res) => {
  try {
    const snapshots = await PolicySnapshot.find({})
      .select("version is_active checksum activated_by activated_at summary createdAt updatedAt")
      .sort({ createdAt: -1 })
      .lean();

    const auditLogs = await AuditLog.find({
      entity_type: "POLICY",
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const availableFolders = ["V2", "V3", "V4"].filter((v) =>
      fs.existsSync(path.join(POLICY_BASE_DIR, v))
    );
    const invalidFilesDir = path.join(POLICY_BASE_DIR, "invalid_V3");
    const invalidTestFiles = fs.existsSync(invalidFilesDir)
      ? fs.readdirSync(invalidFilesDir).filter((f) => f.endsWith(".csv"))
      : [];

    const active = snapshots.find((s) => s.is_active) || null;

    return res.status(200).json({
      success: true,
      active_version: active?.version || "V1",
      snapshots,
      available_folders: availableFolders,
      invalid_test_files: invalidTestFiles,
      audit_logs: auditLogs,
    });
  } catch (error) {
    console.error("Failed to list policy snapshots:", error);
    return res.status(500).json({ success: false, message: "Failed to load policy snapshots." });
  }
};

const getActiveFields = async (req, res) => {
  try {
    const categoryId = String(req.query.category_id || "").trim();
    const taluka = String(req.query.taluka || "").trim();
    const meta = await getActivePolicyFieldsForCategory(categoryId, taluka);
    return res.status(200).json({
      success: true,
      ...meta,
    });
  } catch (error) {
    console.error("Failed to load active policy fields:", error);
    return res.status(500).json({ success: false, message: "Failed to load dynamic policy fields." });
  }
};

const validatePolicyHandler = async (req, res) => {
  try {
    const { version = "V3", invalid_master_file = null, departmentsCsv, categoriesCsv, localRulesCsv, fieldsCsv } = req.body || {};

    let bundle = null;
    if (departmentsCsv && categoriesCsv) {
      bundle = { departmentsCsv, categoriesCsv, localRulesCsv: localRulesCsv || "", fieldsCsv: fieldsCsv || "" };
    } else {
      const folder = path.join(POLICY_BASE_DIR, String(version).trim());
      if (!fs.existsSync(folder)) {
        return res.status(404).json({ success: false, message: `Policy folder '${version}' not found.` });
      }
      bundle = loadPolicyFolderFromDisk(folder);
      if (invalid_master_file) {
        const safeName = path.basename(String(invalid_master_file));
        const badPath = path.join(POLICY_BASE_DIR, "invalid_V3", safeName);
        if (!fs.existsSync(badPath)) {
          return res.status(404).json({ success: false, message: `Invalid test file '${safeName}' not found.` });
        }
        bundle.categoriesCsv = fs.readFileSync(badPath, "utf8");
      }
    }

    const validation = validatePolicyBundle({
      departments: parseCsvText(bundle.departmentsCsv),
      categories: parseCsvText(bundle.categoriesCsv),
      localRules: parseCsvText(bundle.localRulesCsv),
      fields: parseCsvText(bundle.fieldsCsv),
    });

    if (!validation.valid) {
      await createAuditLog({
        actor_type: "ADMIN",
        actor_id: req.user.id.toString(),
        action: "POLICY_UPDATE_REJECTED",
        entity_type: "POLICY",
        entity_id: invalid_master_file ? `${version}:${path.basename(invalid_master_file)}` : String(version),
        decision_summary: `Validation rejected policy ${version} with ${validation.errors.length} error(s). Previous active policy retained.`,
        action_status: "FAILED",
        policy_result: "BLOCKED",
        metadata: { errors: validation.errors.slice(0, 20) },
      });
    }

    return res.status(validation.valid ? 200 : 422).json({
      success: validation.valid,
      version,
      invalid_master_file: invalid_master_file || null,
      validation,
    });
  } catch (error) {
    console.error("Policy validation failed:", error);
    return res.status(500).json({ success: false, message: "Policy validation failed." });
  }
};

const activatePolicyHandler = async (req, res) => {
  try {
    const { version, departmentsCsv, categoriesCsv, localRulesCsv, fieldsCsv } = req.body || {};
    if (!version || typeof version !== "string") {
      return res.status(400).json({ success: false, message: "Policy version is required (e.g. V2, V3, V4)." });
    }

    let bundle = null;
    if (departmentsCsv && categoriesCsv) {
      bundle = {
        departmentsCsv,
        categoriesCsv,
        localRulesCsv: localRulesCsv || "",
        fieldsCsv: fieldsCsv || "",
      };
    } else {
      const folder = path.join(POLICY_BASE_DIR, version.trim());
      if (!fs.existsSync(folder)) {
        return res.status(404).json({ success: false, message: `Policy snapshot folder '${version}' not found.` });
      }
      bundle = loadPolicyFolderFromDisk(folder);
    }

    const result = await activatePolicySnapshot({
      version: version.trim(),
      departmentsCsv: bundle.departmentsCsv,
      categoriesCsv: bundle.categoriesCsv,
      localRulesCsv: bundle.localRulesCsv,
      fieldsCsv: bundle.fieldsCsv,
      actorId: req.user.id.toString(),
    });

    if (!result.success) {
      return res.status(422).json({
        success: false,
        message: "Policy update rejected due to validation errors. Previous active policy remains active.",
        ...result,
      });
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error("Policy activation failed:", error);
    return res.status(500).json({ success: false, message: "Failed to activate policy snapshot." });
  }
};

const submitPolicyAnswers = async (req, res) => {
  try {
    const { grievanceId } = req.params;
    const { answers = {} } = req.body || {};

    if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
      return res.status(400).json({ success: false, message: "answers must be a JSON object." });
    }

    const grievance = await Grievance.findOne({ grievance_id: grievanceId });
    if (!grievance) {
      return res.status(404).json({ success: false, message: "Grievance not found." });
    }

    const meta = await getActivePolicyFieldsForCategory(
      grievance.category_id,
      grievance.broad_location_taluka || ""
    );

    const merged = { ...(grievance.policy_answers || {}), ...answers };
    const check = validateAnswersForRule(
      meta.required_fields.join("|"),
      merged,
      meta.field_definitions
    );

    grievance.policy_answers = merged;
    grievance.missing_required_fields = [...new Set([...check.missing, ...check.invalid])];
    await grievance.save();

    await createAuditLog({
      actor_type: "CITIZEN",
      action: "POLICY_REQUIRED_FIELDS_UPDATED",
      entity_type: "GRIEVANCE",
      entity_id: grievance.grievance_id,
      decision_summary: `Citizen updated dynamic policy fields (${Object.keys(answers).join(", ")}). Remaining missing/invalid: ${grievance.missing_required_fields.length}.`,
      action_status: "SUCCESS",
      metadata: {
        policy_version: meta.version,
        missing: check.missing,
        invalid: check.invalid,
      },
    });

    return res.status(200).json({
      success: true,
      grievance_id: grievance.grievance_id,
      policy_version: meta.version,
      policy_answers: grievance.policy_answers,
      missing_required_fields: grievance.missing_required_fields,
      valid: check.valid,
    });
  } catch (error) {
    console.error("Failed to submit policy answers:", error);
    return res.status(500).json({ success: false, message: "Failed to save required policy answers." });
  }
};

// ============================================================
// EXT-02: ADVERSARIAL INPUTS AUDIT LOGS
// ============================================================

const getAdversarialLogs = async (req, res) => {
  try {
    const logs = await AuditLog.find({
      action: { $in: ["PROMPT_INJECTION_BLOCKED", "UNAUTHORIZED_ACTION_BLOCKED"] },
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const flaggedGrievances = await Grievance.find({ adversarial_detected: true })
      .select("grievance_id category_id assigned_department_id status adversarial_flags sanitized_complaint_text createdAt")
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    return res.status(200).json({
      success: true,
      logs: logs.map((l) => ({
        ...l,
        decision_summary: maskPII(l.decision_summary),
      })),
      flagged_grievances: flaggedGrievances.map((g) => ({
        ...g,
        sanitized_complaint_text: maskPII(g.sanitized_complaint_text),
      })),
    });
  } catch (error) {
    console.error("Failed to load adversarial logs:", error);
    return res.status(500).json({ success: false, message: "Failed to load adversarial logs." });
  }
};

// ============================================================
// EXT-03: DEPARTMENT DEPENDENCIES & HAND-OFF LOOPS
// ============================================================

const listTasks = async (req, res) => {
  try {
    const filter = {};
    if (req.query.grievance_id) {
      filter.grievance_id = String(req.query.grievance_id).trim();
    }
    if (req.user.role === "OFFICER") {
      if (!req.user.department_id) {
        return res.status(403).json({ success: false, message: "Officer department not configured." });
      }
      filter.$or = [
        { department_id: req.user.department_id },
        { senior_officer_owner: req.user.id.toString() },
      ];
    }

    const tasks = await DepartmentTask.find(filter).sort({ createdAt: 1 }).lean();
    const depState = evaluateTaskDependencies(tasks);

    return res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
      dependency_summary: {
        all_complete: depState.all_complete,
        ready_count: depState.ready_tasks.length,
        blocked_count: depState.blocked_tasks.length,
      },
    });
  } catch (error) {
    console.error("Failed to list department tasks:", error);
    return res.status(500).json({ success: false, message: "Failed to list linked tasks." });
  }
};

const createTasksForGrievance = async (req, res) => {
  try {
    const { grievanceId } = req.params;
    const { tasks } = req.body || {};

    const grievance = await Grievance.findOne({ grievance_id: grievanceId });
    if (!grievance) {
      return res.status(404).json({ success: false, message: "Parent grievance not found." });
    }

    if (!Array.isArray(tasks) || tasks.length === 0) {
      return res.status(400).json({ success: false, message: "Provide a non-empty array of linked tasks." });
    }

    const created = [];
    for (const item of tasks) {
      const taskId = item.task_id ? String(item.task_id).trim() : makeId("TASK");
      const deps = Array.isArray(item.depends_on) ? item.depends_on.map((d) => String(d).trim()).filter(Boolean) : [];
      const doc = await DepartmentTask.create({
        task_id: taskId,
        grievance_id: grievanceId,
        title: String(item.title || "Department Task").trim(),
        description: String(item.description || "").trim(),
        department_id: String(item.department_id || grievance.assigned_department_id || "D001").trim(),
        assigned_officer: item.assigned_officer || null,
        deadline: item.deadline ? new Date(item.deadline) : grievance.sla_deadline || new Date(Date.now() + 3 * 86400000),
        mandatory: item.mandatory !== false,
        depends_on: deps,
        status: deps.length > 0 ? "BLOCKED" : "READY",
      });
      created.push(doc);
    }

    await createAuditLog({
      actor_type: req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
      actor_id: req.user.id.toString(),
      action: "LINKED_TASKS_CREATED",
      entity_type: "GRIEVANCE",
      entity_id: grievanceId,
      decision_summary: `Created ${created.length} linked departmental task(s) under ${grievanceId}.`,
      action_status: "SUCCESS",
      metadata: { task_ids: created.map((t) => t.task_id) },
    });

    return res.status(201).json({ success: true, tasks: created });
  } catch (error) {
    console.error("Failed to create linked tasks:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to create linked tasks." });
  }
};

const updateTaskStatus = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { status, completion_note = "" } = req.body || {};
    const allowed = ["READY", "ACTIVE", "COMPLETED"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be READY, ACTIVE, or COMPLETED." });
    }

    const task = await DepartmentTask.findOne({ task_id: taskId });
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    if (req.user.role === "OFFICER" && task.department_id !== req.user.department_id && task.senior_officer_owner !== req.user.id.toString()) {
      return res.status(403).json({ success: false, message: "You are not authorized to update another department's task." });
    }

    // Enforce dependency gating
    if (task.depends_on.length > 0 && ["ACTIVE", "COMPLETED"].includes(status)) {
      const prereqs = await DepartmentTask.find({
        grievance_id: task.grievance_id,
        task_id: { $in: task.depends_on },
      }).lean();
      const incomplete = prereqs.filter((p) => p.status !== "COMPLETED").map((p) => p.task_id);
      if (incomplete.length > 0) {
        return res.status(409).json({
          success: false,
          message: `Task ${taskId} is BLOCKED until prerequisite task(s) are completed: ${incomplete.join(", ")}.`,
          blocked_by: incomplete,
        });
      }
    }

    task.status = status;
    if (status === "COMPLETED") {
      task.completed_at = new Date();
      task.completion_note = String(completion_note || "").trim() || "Completed";
    }
    await task.save();

    // Auto-unlock dependent tasks whose prerequisites are now ALL completed
    const siblings = await DepartmentTask.find({
      grievance_id: task.grievance_id,
      status: "BLOCKED",
      depends_on: task.task_id,
    });
    const unlocked = [];
    for (const sib of siblings) {
      const prereqs = await DepartmentTask.find({
        grievance_id: task.grievance_id,
        task_id: { $in: sib.depends_on },
      }).lean();
      if (prereqs.every((p) => p.status === "COMPLETED")) {
        sib.status = "READY";
        await sib.save();
        unlocked.push(sib.task_id);
      }
    }

    await createAuditLog({
      actor_type: req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
      actor_id: req.user.id.toString(),
      action: "TASK_STATUS_UPDATED",
      entity_type: "TASK",
      entity_id: task.task_id,
      decision_summary: `Task ${task.task_id} moved to ${status}. Unlocked: ${unlocked.join(", ") || "none"}.`,
      action_status: "SUCCESS",
      metadata: { grievance_id: task.grievance_id, unlocked },
    });

    return res.status(200).json({ success: true, task, unlocked_tasks: unlocked });
  } catch (error) {
    console.error("Failed to update task status:", error);
    return res.status(500).json({ success: false, message: "Failed to update task status." });
  }
};

const transferTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { to_department_id, reason = "Transferred", progress_made = false } = req.body || {};

    if (!to_department_id || typeof to_department_id !== "string") {
      return res.status(400).json({ success: false, message: "to_department_id is required." });
    }

    const task = await DepartmentTask.findOne({ task_id: taskId });
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found." });
    }

    if (
      req.user.role === "OFFICER" &&
      task.department_id !== req.user.department_id &&
      task.senior_officer_owner !== req.user.id.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to transfer another department's task.",
      });
    }

    const fromDept = task.department_id;
    const toDept = to_department_id.trim();

    if (fromDept === toDept) {
      return res.status(400).json({ success: false, message: "Task is already assigned to that department." });
    }

    const loopCheck = detectHandoffLoop(task.transfer_history || [], toDept);

    if (loopCheck.loop_detected) {
      task.transfer_history.push({
        from_department_id: fromDept,
        to_department_id: toDept,
        reason: String(reason).trim(),
        progress_made: progress_made === true,
        transferred_by: req.user.id.toString(),
        transferred_at: new Date(),
        blocked_as_loop: true,
      });
      task.loop_detected = true;
      task.loop_alert_reason = loopCheck.reason;
      task.status = "ESCALATED_LOOP";
      task.senior_officer_owner = "SENIOR_OFFICER_REQUIRED";
      await task.save();

      await createAuditLog({
        actor_type: "SYSTEM",
        actor_id: req.user.id.toString(),
        action: "TASK_HANDOFF_LOOP_DETECTED",
        entity_type: "TASK",
        entity_id: task.task_id,
        policy_result: "BLOCKED",
        decision_summary: loopCheck.reason,
        action_status: "SUCCESS",
        metadata: {
          grievance_id: task.grievance_id,
          from_department_id: fromDept,
          attempted_to_department_id: toDept,
          senior_officer_owner: task.senior_officer_owner,
        },
      });

      return res.status(409).json({
        success: false,
        loop_detected: true,
        alert_senior_officer: true,
        message: loopCheck.reason,
        task,
      });
    }

    task.transfer_history.push({
      from_department_id: fromDept,
      to_department_id: toDept,
      reason: String(reason).trim(),
      progress_made: progress_made === true,
      transferred_by: req.user.id.toString(),
      transferred_at: new Date(),
      blocked_as_loop: false,
    });
    task.department_id = toDept;
    await task.save();

    await createAuditLog({
      actor_type: req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
      actor_id: req.user.id.toString(),
      action: "TASK_TRANSFERRED",
      entity_type: "TASK",
      entity_id: task.task_id,
      decision_summary: `Task ${task.task_id} transferred from ${fromDept} to ${toDept}.`,
      action_status: "SUCCESS",
      metadata: { grievance_id: task.grievance_id, from_department_id: fromDept, to_department_id: toDept, progress_made },
    });

    return res.status(200).json({ success: true, loop_detected: false, task });
  } catch (error) {
    console.error("Failed to transfer task:", error);
    return res.status(500).json({ success: false, message: "Failed to transfer task." });
  }
};

// ============================================================
// EXT-04: FIELD VERIFICATION & ANTI-SPOOFING
// ============================================================

const hashFile = (filePath) =>
  new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (d) => hash.update(d));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });

const submitFieldEvidence = async (req, res) => {
  try {
    const {
      grievance_id,
      work_order_id = null,
      before_timestamp = null,
      after_timestamp = null,
      before_location = null,
      after_location = null,
      complaint_location = null,
      officer_note = "",
    } = req.body || {};

    if (!grievance_id) {
      return res.status(400).json({ success: false, message: "grievance_id is required." });
    }

    const grievance = await Grievance.findOne({ grievance_id }).lean();
    if (!grievance) {
      return res.status(404).json({ success: false, message: "Grievance not found." });
    }

    const beforeFile = req.files?.before_photo?.[0] || null;
    const afterFile = req.files?.after_photo?.[0] || null;

    const beforeHash = beforeFile ? await hashFile(beforeFile.path) : null;
    const afterHash = afterFile ? await hashFile(afterFile.path) : null;

    // Check reuse across previous evidence submissions
    let reusedAcrossCases = false;
    let reusedFromId = null;
    if (afterHash) {
      const match = await FieldEvidence.findOne({
        $or: [{ "before_photo.sha256": afterHash }, { "after_photo.sha256": afterHash }],
      })
        .select("evidence_id grievance_id")
        .lean();
      if (match) {
        reusedAcrossCases = true;
        reusedFromId = match.evidence_id;
      }
    }

    const effectiveComplaintLoc =
      complaint_location ||
      [grievance.broad_location_locality, grievance.broad_location_taluka].filter(Boolean).join(", ") ||
      null;

    const assessment = verifyFieldEvidence({
      before: {
        sha256: beforeHash,
        timestamp: before_timestamp || null,
        location: before_location || null,
      },
      after: {
        sha256: afterHash,
        timestamp: after_timestamp || null,
        location: after_location || null,
      },
      complaintLocation: effectiveComplaintLoc,
    });

    if (reusedAcrossCases) {
      assessment.suspicious.push(
        `REUSED_PHOTO_ACROSS_CASES: After photo hash matches existing evidence ${reusedFromId}.`
      );
      assessment.requires_human_review = true;
      assessment.verdict = "SUSPICIOUS_NEEDS_REVIEW";
    }

    // Simple visual change heuristic via file size ratio when both images exist
    let similarityScore = null;
    if (beforeFile && afterFile) {
      if (beforeHash === afterHash) {
        similarityScore = 1.0;
      } else {
        const ratio = Math.min(beforeFile.size, afterFile.size) / Math.max(beforeFile.size, afterFile.size, 1);
        similarityScore = Math.round(ratio * 100) / 100;
        if (similarityScore > 0.98) {
          assessment.uncertain.push(
            "Before and after files have nearly identical sizes; human visual inspection recommended to verify actual repair."
          );
        }
      }
    }

    const evidenceDoc = await FieldEvidence.create({
      evidence_id: makeId("EVD"),
      grievance_id,
      work_order_id: work_order_id || null,
      department_id: req.user.department_id || grievance.assigned_department_id || null,
      submitted_by: req.user.id.toString(),
      before_photo: {
        filename: beforeFile?.filename || null,
        original_name: beforeFile?.originalname || null,
        mime_type: beforeFile?.mimetype || null,
        size_bytes: beforeFile?.size || 0,
        sha256: beforeHash,
        timestamp: before_timestamp ? new Date(before_timestamp) : null,
        location: before_location || null,
      },
      after_photo: {
        filename: afterFile?.filename || null,
        original_name: afterFile?.originalname || null,
        mime_type: afterFile?.mimetype || null,
        size_bytes: afterFile?.size || 0,
        sha256: afterHash,
        timestamp: after_timestamp ? new Date(after_timestamp) : null,
        location: after_location || null,
      },
      complaint_location: effectiveComplaintLoc,
      officer_note: String(officer_note || "").trim() || null,
      assessment: {
        ...assessment,
        similarity_score: similarityScore,
        reused_across_cases: reusedAcrossCases,
        reused_from_evidence_id: reusedFromId,
      },
      review_status:
        assessment.verdict === "UNCERTAIN_REQUEST_EVIDENCE"
          ? "ADDITIONAL_EVIDENCE_REQUESTED"
          : "PENDING_HUMAN_REVIEW",
    });

    await createAuditLog({
      actor_type: req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
      actor_id: req.user.id.toString(),
      action: "FIELD_EVIDENCE_ASSESSED",
      entity_type: "EVIDENCE",
      entity_id: evidenceDoc.evidence_id,
      policy_result: assessment.verdict === "SUSPICIOUS_NEEDS_REVIEW" ? "HUMAN_REVIEW" : "PASSED",
      decision_summary: `Evidence ${evidenceDoc.evidence_id} assessed as ${assessment.verdict}. AI alone cannot close the grievance.`,
      action_status: "SUCCESS",
      metadata: {
        grievance_id,
        reused_across_cases: reusedAcrossCases,
        suspicious_count: assessment.suspicious.length,
        uncertain_count: assessment.uncertain.length,
      },
    });

    return res.status(201).json({ success: true, evidence: evidenceDoc });
  } catch (error) {
    console.error("Failed to submit field evidence:", error);
    return res.status(500).json({ success: false, message: "Failed to submit field evidence." });
  }
};

const listFieldEvidence = async (req, res) => {
  try {
    const filter = {};
    if (req.query.grievance_id) {
      filter.grievance_id = String(req.query.grievance_id).trim();
    }
    if (req.user.role === "OFFICER") {
      filter.department_id = req.user.department_id;
    }
    const items = await FieldEvidence.find(filter).sort({ createdAt: -1 }).limit(50).lean();
    return res.status(200).json({ success: true, count: items.length, evidence: items });
  } catch (error) {
    console.error("Failed to list field evidence:", error);
    return res.status(500).json({ success: false, message: "Failed to list field evidence." });
  }
};

const getEvidenceFile = async (req, res) => {
  try {
    const { evidenceId, kind } = req.params;
    if (!["before", "after"].includes(kind)) {
      return res.status(400).json({ success: false, message: "kind must be 'before' or 'after'." });
    }
    const doc = await FieldEvidence.findOne({ evidence_id: evidenceId }).lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: "Evidence not found." });
    }
    if (req.user.role === "OFFICER" && doc.department_id && doc.department_id !== req.user.department_id) {
      return res.status(403).json({ success: false, message: "Unauthorized access to evidence from another department." });
    }
    const meta = kind === "before" ? doc.before_photo : doc.after_photo;
    if (!meta?.filename) {
      return res.status(404).json({ success: false, message: "Requested photo not uploaded." });
    }
    const safeFile = path.basename(meta.filename);
    const fullPath = path.join(EVIDENCE_UPLOAD_DIR, safeFile);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: "Evidence file missing on server." });
    }
    return res.sendFile(fullPath);
  } catch (error) {
    console.error("Failed to serve evidence file:", error);
    return res.status(500).json({ success: false, message: "Failed to retrieve evidence file." });
  }
};

const reviewFieldEvidence = async (req, res) => {
  try {
    const { evidenceId } = req.params;
    const { review_status, review_note = "" } = req.body || {};
    const allowed = ["REVIEWED_ACCEPTED", "REVIEWED_REJECTED", "ADDITIONAL_EVIDENCE_REQUESTED"];
    if (!allowed.includes(review_status)) {
      return res.status(400).json({ success: false, message: "Invalid review_status." });
    }

    const doc = await FieldEvidence.findOne({ evidence_id: evidenceId });
    if (!doc) {
      return res.status(404).json({ success: false, message: "Evidence not found." });
    }

    if (req.user.role === "OFFICER" && doc.department_id && doc.department_id !== req.user.department_id) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to review evidence from another department.",
      });
    }

    doc.review_status = review_status;
    doc.reviewed_by = req.user.id.toString();
    doc.review_note = String(review_note || "").trim() || null;
    doc.reviewed_at = new Date();
    await doc.save();

    await createAuditLog({
      actor_type: req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
      actor_id: req.user.id.toString(),
      action: "FIELD_EVIDENCE_REVIEWED",
      entity_type: "EVIDENCE",
      entity_id: doc.evidence_id,
      decision_summary: `Human reviewer marked evidence ${doc.evidence_id} as ${review_status}.`,
      action_status: "SUCCESS",
      metadata: { grievance_id: doc.grievance_id, review_note: doc.review_note },
    });

    return res.status(200).json({ success: true, evidence: doc });
  } catch (error) {
    console.error("Failed to review field evidence:", error);
    return res.status(500).json({ success: false, message: "Failed to review field evidence." });
  }
};

// ============================================================
// EXT-05: SILENT CITIZENS & POOR CONNECTIVITY
// ============================================================

const resumeDraft = async (req, res) => {
  try {
    const { grievanceId } = req.params;
    const token = String(req.query.resume_token || req.headers["x-resume-token"] || "").trim();

    if (!token) {
      return res.status(401).json({ success: false, message: "resume_token is required to resume a draft securely." });
    }

    const grievance = await Grievance.findOne({
      grievance_id: grievanceId,
      draft_resume_token: token,
    }).lean();

    if (!grievance) {
      return res.status(404).json({ success: false, message: "Draft not found or resume token is invalid." });
    }

    return res.status(200).json({
      success: true,
      grievance: {
        grievance_id: grievance.grievance_id,
        status: grievance.status,
        complaint_text: grievance.complaint_text,
        language: grievance.language,
        broad_location_taluka: grievance.broad_location_taluka,
        broad_location_locality: grievance.broad_location_locality,
        clarification_required: grievance.clarification_required,
        clarification_question: grievance.clarification_question,
        missing_required_fields: grievance.missing_required_fields || [],
        policy_answers: grievance.policy_answers || {},
        category_id: grievance.category_id,
        subcategory: grievance.subcategory,
        department_id: grievance.assigned_department_id || grievance.department_id,
        priority: grievance.priority,
        human_review_required: grievance.human_review_required,
        citizen_confirmed: grievance.citizen_confirmed,
      },
    });
  } catch (error) {
    console.error("Failed to resume draft:", error);
    return res.status(500).json({ success: false, message: "Failed to resume draft." });
  }
};

const listSilentCitizens = async (req, res) => {
  try {
    const filter = {
      status: { $in: ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "REOPENED"] },
      $or: [
        { clarification_required: true },
        { urgent_unanswered_flag: true },
        { missing_required_fields: { $exists: true, $not: { $size: 0 } } },
      ],
    };
    if (req.user.role === "OFFICER") {
      filter.assigned_department_id = req.user.department_id;
    }

    const cases = await Grievance.find(filter)
      .select(
        "grievance_id category_id priority status assigned_department_id clarification_required clarification_question last_clarification_prompt_at missing_required_fields reminder_count reminder_sent_at urgent_unanswered_flag createdAt"
      )
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      count: cases.length,
      cases,
      policy_note: "Citizen silence NEVER counts as agreement that a problem is fixed.",
    });
  } catch (error) {
    console.error("Failed to list silent citizens:", error);
    return res.status(500).json({ success: false, message: "Failed to list pending citizen follow-ups." });
  }
};

const scanSilentCitizens = async (req, res) => {
  try {
    const { simulated_now = null, reminder_after_hours = 24 } = req.body || {};
    const now = simulated_now ? new Date(simulated_now) : new Date();

    const candidates = await Grievance.find({
      status: { $in: ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "REOPENED"] },
      $or: [{ clarification_required: true }, { missing_required_fields: { $exists: true, $not: { $size: 0 } } }],
    });

    const reminders = [];
    for (const g of candidates) {
      const check = evaluateCitizenSilence({
        clarification_required: g.clarification_required || (g.missing_required_fields || []).length > 0,
        last_prompt_at: g.last_clarification_prompt_at || g.createdAt,
        priority: g.priority,
        now,
        reminderAfterHours: Number(reminder_after_hours) || 24,
      });

      if (check.reminder_due) {
        g.reminder_count = (g.reminder_count || 0) + 1;
        g.reminder_sent_at = now;
        if (check.flag_urgent_human_attention) {
          g.urgent_unanswered_flag = true;
        }
        await g.save();

        await createAuditLog({
          actor_type: "SYSTEM",
          action: "CITIZEN_REMINDER_SENT",
          entity_type: "GRIEVANCE",
          entity_id: g.grievance_id,
          decision_summary: `Mock reminder #${g.reminder_count} queued for unanswered grievance (urgent_flag=${check.flag_urgent_human_attention}). Auto-close blocked.`,
          action_status: "SUCCESS",
          metadata: {
            elapsed_hours: check.elapsed_hours,
            urgent_flag: check.flag_urgent_human_attention,
            auto_close_allowed: false,
            simulated: Boolean(simulated_now),
          },
        });

        reminders.push({
          grievance_id: g.grievance_id,
          priority: g.priority,
          elapsed_hours: check.elapsed_hours,
          reminder_count: g.reminder_count,
          urgent_unanswered_flag: g.urgent_unanswered_flag,
          auto_close_allowed: false,
        });
      }
    }

    return res.status(200).json({
      success: true,
      evaluated_at: now,
      reminders_sent: reminders.length,
      reminders,
    });
  } catch (error) {
    console.error("Silent citizen scan failed:", error);
    return res.status(500).json({ success: false, message: "Silent citizen scan failed." });
  }
};

// ============================================================
// EXT-06: RECURRING HOTSPOTS & POSSIBLE ROOT CAUSES
// ============================================================

const analyzeHotspots = async (req, res) => {
  try {
    const grievances = await Grievance.find({
      category_id: { $ne: null },
    })
      .select("grievance_id category_id assigned_department_id department_id broad_location_taluka broad_location_locality status createdAt")
      .lean();

    const groups = new Map();
    for (const g of grievances) {
      const taluka = String(g.broad_location_taluka || "Unknown").trim();
      const locality = String(g.broad_location_locality || "Unknown").trim();
      const key = `${g.category_id}||${taluka.toLowerCase()}||${locality.toLowerCase()}`;
      if (!groups.has(key)) {
        groups.set(key, {
          category_id: g.category_id,
          department_id: g.assigned_department_id || g.department_id || null,
          taluka,
          locality,
          cases: [],
        });
      }
      groups.get(key).cases.push(g);
    }

    const results = [];
    for (const group of groups.values()) {
      if (group.cases.length < 2) continue;
      const classification = classifyHotspotPattern(group.cases);
      const hotspotId = `HSP-${group.category_id}-${group.taluka}-${group.locality}`
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, "_")
        .slice(0, 60);

      const possibleRootCause =
        classification.pattern === "RECURRING_HOTSPOT"
          ? `Repeated ${group.category_id} incidents across ${classification.span_days} days in ${group.locality}, ${group.taluka} may indicate underlying aging infrastructure (e.g., damaged pipeline/sub-surface fault).`
          : classification.explanation;

      const preventiveRec =
        classification.propose_preventive_inspection
          ? `Schedule a preventive field inspection (mock recommendation) for ${group.locality}, ${group.taluka} covering ${group.cases.length} cited case(s). Requires human officer approval.`
          : null;

      const doc = await HotspotRecommendation.findOneAndUpdate(
        { hotspot_id: hotspotId },
        {
          $set: {
            category_id: group.category_id,
            department_id: group.department_id,
            taluka: group.taluka,
            locality: group.locality,
            pattern: classification.pattern,
            span_days: classification.span_days || 0,
            cited_cases: group.cases.map((c) => ({
              grievance_id: c.grievance_id,
              created_at: c.createdAt,
              status: c.status,
              locality: c.broad_location_locality || group.locality,
              taluka: c.broad_location_taluka || group.taluka,
            })),
            possible_root_cause: possibleRootCause,
            uncertainty_note:
              classification.uncertainty_note ||
              "Grouped reports within a short window indicate duplicate reporting of a single event rather than a confirmed structural failure.",
            preventive_recommendation: preventiveRec,
            propose_preventive_inspection: classification.propose_preventive_inspection,
            is_mock_recommendation: true,
          },
          $setOnInsert: {
            review_status: classification.propose_preventive_inspection ? "PENDING_REVIEW" : "MONITORING",
          },
        },
        { upsert: true, new: true }
      );
      results.push(doc);
    }

    await createAuditLog({
      actor_type: req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
      actor_id: req.user.id.toString(),
      action: "HOTSPOT_ANALYSIS_COMPLETED",
      entity_type: "HOTSPOT",
      entity_id: "GLOBAL",
      decision_summary: `Analyzed ${grievances.length} grievance(s) and identified ${results.length} locality cluster(s).`,
      action_status: "SUCCESS",
      metadata: {
        recurring_count: results.filter((r) => r.pattern === "RECURRING_HOTSPOT").length,
        duplicate_cluster_count: results.filter((r) => r.pattern === "MULTIPLE_REPORTS_OF_ONE_INCIDENT").length,
      },
    });

    return res.status(200).json({
      success: true,
      analyzed_grievances: grievances.length,
      count: results.length,
      hotspots: results,
    });
  } catch (error) {
    console.error("Hotspot analysis failed:", error);
    return res.status(500).json({ success: false, message: "Failed to analyze recurring hotspots." });
  }
};

const listHotspots = async (req, res) => {
  try {
    const items = await HotspotRecommendation.find({})
      .sort({ propose_preventive_inspection: -1, span_days: -1 })
      .limit(50)
      .lean();
    return res.status(200).json({ success: true, count: items.length, hotspots: items });
  } catch (error) {
    console.error("Failed to list hotspots:", error);
    return res.status(500).json({ success: false, message: "Failed to list hotspots." });
  }
};

const reviewHotspot = async (req, res) => {
  try {
    const { hotspotId } = req.params;
    const { review_status, review_note = "" } = req.body || {};
    const allowed = ["APPROVED_INSPECTION", "DISMISSED", "MONITORING"];
    if (!allowed.includes(review_status)) {
      return res.status(400).json({ success: false, message: "Invalid review_status." });
    }

    const doc = await HotspotRecommendation.findOneAndUpdate(
      { hotspot_id: hotspotId },
      {
        $set: {
          review_status,
          review_note: String(review_note || "").trim() || null,
          reviewed_by: req.user.id.toString(),
          reviewed_at: new Date(),
        },
      },
      { new: true }
    );
    if (!doc) {
      return res.status(404).json({ success: false, message: "Hotspot recommendation not found." });
    }

    await createAuditLog({
      actor_type: req.user.role === "ADMIN" ? "ADMIN" : "HUMAN_OFFICER",
      actor_id: req.user.id.toString(),
      action: "HOTSPOT_REVIEWED",
      entity_type: "HOTSPOT",
      entity_id: hotspotId,
      decision_summary: `Hotspot ${hotspotId} marked ${review_status}. No automatic real-world dispatch performed.`,
      action_status: "SUCCESS",
      metadata: { review_note: doc.review_note },
    });

    return res.status(200).json({ success: true, hotspot: doc });
  } catch (error) {
    console.error("Failed to review hotspot:", error);
    return res.status(500).json({ success: false, message: "Failed to review hotspot." });
  }
};

// ============================================================
// EXT-07: REOPENING & ESCALATING MISSED DEADLINES
// ============================================================

const disputeAndReopen = async (req, res) => {
  try {
    const { grievanceId } = req.params;
    const { reason = "", simulated_now = null } = req.body || {};
    const cleanReason = String(reason || "").trim();

    if (cleanReason.length < 5) {
      return res.status(400).json({ success: false, message: "Dispute reason must contain at least 5 characters." });
    }

    const grievance = await Grievance.findOne({ grievance_id: grievanceId });
    if (!grievance) {
      return res.status(404).json({ success: false, message: "Grievance not found." });
    }

    if (!["RESOLVED", "IN_PROGRESS", "REOPENED"].includes(grievance.status)) {
      return res.status(409).json({
        success: false,
        message: `Grievance in status ${grievance.status} cannot be disputed right now.`,
      });
    }

    const now = simulated_now ? new Date(simulated_now) : new Date();
    const triggerKey = `DISPUTE:${grievance.grievance_id}:${grievance.reopened_count || 0}`;

    const esc = computeNextEscalation({
      currentLevel: grievance.escalation_level || "DUTY_OFFICER",
      triggerKey,
      processedTriggers: grievance.processed_escalation_triggers || [],
      escalationHours: grievance.escalation_hours || { supervisor_hours: 24, senior_hours: 12 },
      now,
    });

    if (!esc.escalated && esc.reason === "TRIGGER_ALREADY_PROCESSED") {
      return res.status(200).json({
        success: true,
        idempotent: true,
        message: "This dispute trigger was already processed.",
        grievance_id: grievance.grievance_id,
        escalation_level: grievance.escalation_level,
      });
    }

    const prevDeadline = grievance.escalation_deadline || grievance.sla_deadline || null;
    const historyEntry = {
      event: "CITIZEN_DISPUTE_REOPENED",
      trigger_key: triggerKey,
      previous_level: grievance.escalation_level || "DUTY_OFFICER",
      new_level: esc.level,
      previous_deadline: prevDeadline,
      new_deadline: esc.next_deadline,
      reason: cleanReason,
      at: now,
      simulated: Boolean(simulated_now),
    };

    grievance.status = "REOPENED";
    grievance.reopened_count = (grievance.reopened_count || 0) + 1;
    grievance.dispute_reason = cleanReason;
    grievance.disputed_at = now;
    grievance.escalation_level = esc.level;
    grievance.escalation_owner = esc.level;
    grievance.escalation_deadline = esc.next_deadline;
    grievance.human_intervention_required = esc.flag_human_intervention === true;
    grievance.processed_escalation_triggers = [
      ...(grievance.processed_escalation_triggers || []),
      triggerKey,
    ];
    grievance.escalation_history = [...(grievance.escalation_history || []), historyEntry];
    await grievance.save();

    await createAuditLog({
      actor_type: "CITIZEN",
      action: "GRIEVANCE_DISPUTED_REOPENED",
      entity_type: "GRIEVANCE",
      entity_id: grievance.grievance_id,
      decision_summary: `Citizen disputed resolution. Same grievance reopened & escalated to ${esc.level}.`,
      action_status: "SUCCESS",
      metadata: historyEntry,
    });

    return res.status(200).json({
      success: true,
      message: `Grievance reopened and escalated to ${esc.level}.`,
      grievance: {
        grievance_id: grievance.grievance_id,
        status: grievance.status,
        reopened_count: grievance.reopened_count,
        escalation_level: grievance.escalation_level,
        escalation_deadline: grievance.escalation_deadline,
        human_intervention_required: grievance.human_intervention_required,
        escalation_history: grievance.escalation_history,
      },
    });
  } catch (error) {
    console.error("Failed to dispute grievance:", error);
    return res.status(500).json({ success: false, message: "Failed to process citizen dispute." });
  }
};

const runEscalationCheck = async (req, res) => {
  try {
    const { simulated_now = null, grievance_id = null } = req.body || {};
    const now = simulated_now ? new Date(simulated_now) : new Date();

    const filter = {
      status: { $in: ["SUBMITTED", "UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "REOPENED"] },
    };
    if (grievance_id) {
      filter.grievance_id = String(grievance_id).trim();
    }

    const candidates = await Grievance.find(filter);
    const escalated = [];

    for (const g of candidates) {
      const deadline = g.escalation_deadline || g.sla_deadline;
      if (!deadline) continue;
      if (now.getTime() <= new Date(deadline).getTime()) continue;

      const currentLevel = g.escalation_level || "DUTY_OFFICER";
      const triggerKey = `SLA_MISS:${g.grievance_id}:${currentLevel}:${new Date(deadline).toISOString()}`;

      const esc = computeNextEscalation({
        currentLevel,
        triggerKey,
        processedTriggers: g.processed_escalation_triggers || [],
        escalationHours: g.escalation_hours || { supervisor_hours: 24, senior_hours: 12 },
        now,
      });

      if (!esc.escalated) {
        if (esc.flag_human_intervention && !g.human_intervention_required) {
          g.human_intervention_required = true;
          await g.save();
        }
        continue;
      }

      const historyEntry = {
        event: "MISSED_SLA_ESCALATED",
        trigger_key: triggerKey,
        previous_level: currentLevel,
        new_level: esc.level,
        previous_deadline: deadline,
        new_deadline: esc.next_deadline,
        reason: `Missed ${currentLevel} deadline (${new Date(deadline).toISOString()})`,
        at: now,
        simulated: Boolean(simulated_now),
      };

      g.escalation_level = esc.level;
      g.escalation_owner = esc.level;
      g.escalation_deadline = esc.next_deadline;
      g.human_intervention_required = esc.flag_human_intervention === true;
      g.processed_escalation_triggers = [...(g.processed_escalation_triggers || []), triggerKey];
      g.escalation_history = [...(g.escalation_history || []), historyEntry];
      await g.save();

      await createAuditLog({
        actor_type: "SYSTEM",
        action: "GRIEVANCE_SLA_ESCALATED",
        entity_type: "GRIEVANCE",
        entity_id: g.grievance_id,
        decision_summary: `Escalated ${g.grievance_id} from ${currentLevel} to ${esc.level} (missed deadline).`,
        action_status: "SUCCESS",
        metadata: historyEntry,
      });

      escalated.push({
        grievance_id: g.grievance_id,
        previous_level: currentLevel,
        new_level: esc.level,
        new_deadline: esc.next_deadline,
        human_intervention_required: g.human_intervention_required,
      });
    }

    return res.status(200).json({
      success: true,
      evaluated_at: now,
      simulated: Boolean(simulated_now),
      escalated_count: escalated.length,
      escalated,
    });
  } catch (error) {
    console.error("Escalation check failed:", error);
    return res.status(500).json({ success: false, message: "Escalation check failed." });
  }
};

const listEscalations = async (req, res) => {
  try {
    const filter = {
      $or: [
        { escalation_level: { $ne: "DUTY_OFFICER" } },
        { reopened_count: { $gt: 0 } },
        { human_intervention_required: true },
        { status: "REOPENED" },
      ],
    };
    if (req.user.role === "OFFICER") {
      filter.assigned_department_id = req.user.department_id;
    }

    const items = await Grievance.find(filter)
      .select(
        "grievance_id category_id subcategory assigned_department_id status escalation_level escalation_owner escalation_deadline escalation_history reopened_count dispute_reason disputed_at human_intervention_required sla_deadline createdAt"
      )
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({ success: true, count: items.length, escalations: items });
  } catch (error) {
    console.error("Failed to list escalations:", error);
    return res.status(500).json({ success: false, message: "Failed to list escalations." });
  }
};

module.exports = {
  EVIDENCE_UPLOAD_DIR,
  // EXT-01
  listPolicySnapshots,
  getActiveFields,
  validatePolicyHandler,
  activatePolicyHandler,
  submitPolicyAnswers,
  // EXT-02
  getAdversarialLogs,
  // EXT-03
  listTasks,
  createTasksForGrievance,
  updateTaskStatus,
  transferTask,
  // EXT-04
  submitFieldEvidence,
  listFieldEvidence,
  getEvidenceFile,
  reviewFieldEvidence,
  // EXT-05
  resumeDraft,
  listSilentCitizens,
  scanSilentCitizens,
  // EXT-06
  analyzeHotspots,
  listHotspots,
  reviewHotspot,
  // EXT-07
  disputeAndReopen,
  runEscalationCheck,
  listEscalations,
};
