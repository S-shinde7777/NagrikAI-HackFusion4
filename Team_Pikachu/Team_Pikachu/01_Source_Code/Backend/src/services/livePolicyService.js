const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const PolicySnapshot = require("../models/PolicySnapshot");
const Grievance = require("../models/Grievance");
const Category = require("../models/Category");
const Department = require("../models/Department");
const { createAuditLog } = require("./auditService");

const OPEN_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "REOPENED",
];

const parseBool = (value) => {
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "true") return true;
  if (s === "false") return false;
  return null;
};

const parseCsvText = (csvText) => {
  if (typeof csvText !== "string") return [];
  const clean = csvText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = clean.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const splitRow = (line) => {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out.map((c) => c.trim());
  };

  const headers = splitRow(lines[0]);
  return lines.slice(1).map((line, idx) => {
    const values = splitRow(line);
    const row = { _row: idx + 2 };
    headers.forEach((h, i) => {
      row[h] = values[i] ?? "";
    });
    return row;
  });
};

const validatePolicyBundle = ({ departments, categories, localRules = [], fields = [] }) => {
  const errors = [];
  const deptIds = new Set();

  for (const row of departments) {
    const id = String(row.department_id || "").trim();
    if (!id) {
      errors.push({ file: "department_directory.csv", row: row._row, reason: "Missing department_id" });
      continue;
    }
    if (deptIds.has(id)) {
      errors.push({ file: "department_directory.csv", row: row._row, reason: `Duplicate department_id: ${id}` });
    }
    deptIds.add(id);
  }

  const catIds = new Set();
  for (const row of categories) {
    const id = String(row.category_id || "").trim();
    if (!id) {
      errors.push({ file: "grievance_category_master.csv", row: row._row, reason: "Missing category_id" });
      continue;
    }
    if (catIds.has(id)) {
      errors.push({ file: "grievance_category_master.csv", row: row._row, reason: `Duplicate category_id: ${id}` });
    }
    catIds.add(id);

    const deptId = String(row.responsible_department_id || "").trim();
    if (!deptIds.has(deptId)) {
      errors.push({
        file: "grievance_category_master.csv",
        row: row._row,
        reason: `Unknown responsible_department_id: ${deptId}`,
      });
    }

    const slaDays = Number(row.sla_days);
    if (!Number.isFinite(slaDays) || slaDays <= 0) {
      errors.push({
        file: "grievance_category_master.csv",
        row: row._row,
        reason: `Non-positive or invalid sla_days: ${row.sla_days}`,
      });
    }

    const sensitive = parseBool(row.sensitive);
    const identityHiding = parseBool(row.identity_hiding);
    const autoAllowed = parseBool(row.auto_resolution_allowed);
    if (sensitive === null || identityHiding === null || autoAllowed === null) {
      errors.push({
        file: "grievance_category_master.csv",
        row: row._row,
        reason: "Invalid boolean value for sensitive/identity_hiding/auto_resolution_allowed",
      });
    } else if ((sensitive || identityHiding) && autoAllowed) {
      errors.push({
        file: "grievance_category_master.csv",
        row: row._row,
        reason: `Unsafe auto_resolution_allowed=True for protected category ${id}`,
      });
    }
  }

  const ruleKeys = new Set();
  for (const row of localRules) {
    const catId = String(row.category_id || "").trim();
    const taluka = String(row.taluka || "").trim();
    const key = `${catId}||${taluka}`;
    if (!catIds.has(catId)) {
      errors.push({ file: "local_rules.csv", row: row._row, reason: `Unknown category_id: ${catId}` });
    }
    if (ruleKeys.has(key)) {
      errors.push({ file: "local_rules.csv", row: row._row, reason: `Duplicate rule for (${catId}, ${taluka})` });
    }
    ruleKeys.add(key);

    const deptId = String(row.department_id || "").trim();
    if (deptId && !deptIds.has(deptId)) {
      errors.push({ file: "local_rules.csv", row: row._row, reason: `Unknown department_id: ${deptId}` });
    }

    const slaDays = Number(row.sla_days);
    if (!Number.isFinite(slaDays) || slaDays <= 0) {
      errors.push({ file: "local_rules.csv", row: row._row, reason: `Invalid sla_days: ${row.sla_days}` });
    }
  }

  const validTypes = new Set(["text", "integer", "boolean", "enum"]);
  const fieldIds = new Set();
  for (const row of fields) {
    const fid = String(row.field_id || "").trim();
    const ftype = String(row.type || "").trim().toLowerCase();
    if (!fid) {
      errors.push({ file: "fields.csv", row: row._row, reason: "Missing field_id" });
      continue;
    }
    if (fieldIds.has(fid)) {
      errors.push({ file: "fields.csv", row: row._row, reason: `Duplicate field_id: ${fid}` });
    }
    fieldIds.add(fid);
    if (!validTypes.has(ftype)) {
      errors.push({ file: "fields.csv", row: row._row, reason: `Invalid field type: ${ftype}` });
    }
  }

  // Cross-check category required_fields against fields.csv
  if (fieldIds.size > 0) {
    for (const row of categories) {
      const reqStr = String(row.required_fields || "").trim();
      if (!reqStr) continue;
      const reqList = reqStr.split("|").map((s) => s.trim()).filter(Boolean);
      for (const fid of reqList) {
        if (!fieldIds.has(fid)) {
          errors.push({
            file: "grievance_category_master.csv",
            row: row._row,
            reason: `Unknown required field '${fid}' referenced by category ${row.category_id} (not defined in fields.csv)`,
          });
        }
      }
    }
  }

  // Validate evidence_mode & escalation_hours when present
  const validEvidenceModes = new Set(["", "standard", "before_after", "officer_note"]);
  for (const row of categories) {
    const em = String(row.evidence_mode || "").trim().toLowerCase();
    if (!validEvidenceModes.has(em)) {
      errors.push({
        file: "grievance_category_master.csv",
        row: row._row,
        reason: `Invalid evidence_mode '${row.evidence_mode}' on category ${row.category_id}`,
      });
    }
    const esc = String(row.escalation_hours || "").trim();
    if (esc) {
      const parts = esc.split("|").map((n) => Number(n.trim()));
      if (parts.length !== 2 || !parts.every((n) => Number.isFinite(n) && n > 0)) {
        errors.push({
          file: "grievance_category_master.csv",
          row: row._row,
          reason: `Invalid escalation_hours '${esc}' on category ${row.category_id} (expected positive 'supervisor|senior')`,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

const validateFieldAnswer = (fieldDef, rawValue) => {
  const type = String(fieldDef.type || "").trim().toLowerCase();
  const constraint = String(fieldDef.constraint || "").trim();

  if (type === "text") {
    return typeof rawValue === "string" && rawValue.trim().length > 0;
  }
  if (type === "boolean") {
    return typeof rawValue === "boolean";
  }
  if (type === "integer") {
    if (typeof rawValue !== "number" || !Number.isInteger(rawValue)) return false;
    if (constraint.includes("..")) {
      const [minStr, maxStr] = constraint.split("..");
      const min = Number(minStr);
      const max = Number(maxStr);
      if (Number.isFinite(min) && rawValue < min) return false;
      if (Number.isFinite(max) && rawValue > max) return false;
    }
    return true;
  }
  if (type === "enum") {
    const choices = constraint.split("|").map((c) => c.trim()).filter(Boolean);
    return typeof rawValue === "string" && choices.includes(rawValue);
  }
  return false;
};

const validateAnswersForRule = (requiredFieldsStr, answersObj, fieldDefs) => {
  const required = String(requiredFieldsStr || "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  const defMap = new Map(fieldDefs.map((f) => [String(f.field_id).trim(), f]));
  const missing = [];
  const invalid = [];

  for (const fieldId of required) {
    if (!answersObj || !(fieldId in answersObj) || answersObj[fieldId] === undefined || answersObj[fieldId] === null) {
      missing.push(fieldId);
      continue;
    }
    const def = defMap.get(fieldId);
    if (def && !validateFieldAnswer(def, answersObj[fieldId])) {
      invalid.push(fieldId);
    }
  }

  return { missing, invalid, valid: missing.length === 0 && invalid.length === 0 };
};

const parseEscalationHours = (value) => {
  const s = String(value || "").trim();
  if (!s.includes("|")) return { supervisor_hours: 24, senior_hours: 12 };
  const [sup, sen] = s.split("|").map((n) => Number(n.trim()));
  return {
    supervisor_hours: Number.isFinite(sup) && sup > 0 ? sup : 24,
    senior_hours: Number.isFinite(sen) && sen > 0 ? sen : 12,
  };
};

const activatePolicySnapshot = async ({
  version,
  departmentsCsv,
  categoriesCsv,
  localRulesCsv = "",
  fieldsCsv = "",
  actorId = "SYSTEM",
}) => {
  const departments = parseCsvText(departmentsCsv);
  const categories = parseCsvText(categoriesCsv);
  const localRules = parseCsvText(localRulesCsv);
  const fields = parseCsvText(fieldsCsv);

  const validation = validatePolicyBundle({ departments, categories, localRules, fields });
  if (!validation.valid) {
    await createAuditLog({
      actor_type: "ADMIN",
      actor_id: actorId,
      action: "POLICY_UPDATE_REJECTED",
      entity_type: "POLICY",
      entity_id: version,
      decision_summary: `Policy snapshot ${version} rejected with ${validation.errors.length} validation error(s). Previous policy remains active.`,
      action_status: "FAILED",
      metadata: { errors: validation.errors.slice(0, 20) },
    });
    return { success: false, version, errors: validation.errors };
  }

  const checksum = crypto
    .createHash("sha256")
    .update(`${version}:${departmentsCsv}:${categoriesCsv}:${localRulesCsv}:${fieldsCsv}`)
    .digest("hex");

  const existing = await PolicySnapshot.findOne({ version });
  if (existing && existing.checksum === checksum && existing.is_active) {
    return {
      success: true,
      idempotent: true,
      version,
      message: `Policy ${version} is already active with identical content. No duplicate updates applied.`,
    };
  }

  // Deactivate previous active snapshot and activate new one
  await PolicySnapshot.updateMany({ is_active: true }, { $set: { is_active: false } });

  const snapshot = await PolicySnapshot.findOneAndUpdate(
    { version },
    {
      $set: {
        is_active: true,
        checksum,
        departments,
        categories,
        local_rules: localRules,
        fields,
        activated_by: actorId,
        activated_at: new Date(),
        summary: {
          departments_count: departments.length,
          categories_count: categories.length,
          local_rules_count: localRules.length,
          fields_count: fields.length,
        },
      },
    },
    { upsert: true, new: true }
  );

  // Sync live Department & Category collections without deleting unrelated records
  for (const dept of departments) {
    await Department.findOneAndUpdate(
      { department_id: dept.department_id },
      {
        $set: {
          department_name: dept.department_name,
          mock_webhook_url: dept.mock_webhook_url || dept.webhook_url || "",
        },
      },
      { upsert: true }
    );
  }

  for (const cat of categories) {
    await Category.findOneAndUpdate(
      { category_id: cat.category_id },
      {
        $set: {
          category: cat.category,
          subcategory: cat.subcategory,
          responsible_department_id: cat.responsible_department_id,
          sla_days: Number(cat.sla_days),
          sensitive: parseBool(cat.sensitive) === true,
          identity_hiding: parseBool(cat.identity_hiding) === true,
          auto_resolution_allowed: parseBool(cat.auto_resolution_allowed) === true,
          policy_note: cat.policy_note || "",
        },
      },
      { upsert: true }
    );
  }

  // Re-evaluate open cases while preserving grievance_id, createdAt, and history
  const catMap = new Map(categories.map((c) => [c.category_id, c]));
  const ruleMap = new Map(
    localRules.map((r) => [`${String(r.category_id).trim()}||${String(r.taluka).trim()}`, r])
  );

  const openCases = await Grievance.find({ status: { $in: OPEN_STATUSES } });
  let reevaluatedCount = 0;

  for (const g of openCases) {
    if (!g.category_id) continue;
    const cat = catMap.get(g.category_id);
    if (!cat) continue;

    const rule = ruleMap.get(`${g.category_id}||${g.broad_location_taluka || ""}`);
    const effectiveDept = rule?.department_id || cat.responsible_department_id;
    const effectiveSlaDays = Number(rule?.sla_days || cat.sla_days);
    const submissionDate = g.createdAt || new Date();
    const newDeadline = new Date(submissionDate.getTime() + effectiveSlaDays * 86400000);

    const sensitive = parseBool(cat.sensitive) === true;
    const identityHiding = parseBool(cat.identity_hiding) === true;
    const autoAllowed = parseBool(cat.auto_resolution_allowed) === true;
    const requireReview =
      sensitive ||
      identityHiding ||
      !autoAllowed ||
      parseBool(rule?.require_review) === true;

    const evidenceMode = String(cat.evidence_mode || "").trim().toLowerCase();
    const normalizedEvidenceMode = ["before_after", "officer_note"].includes(evidenceMode)
      ? evidenceMode
      : "standard";
    const escHours = parseEscalationHours(cat.escalation_hours);
    const answerCheck = validateAnswersForRule(cat.required_fields, g.policy_answers || {}, fields);

    // Record history without losing prior values or grievance ID
    const prevRecord = {
      changed_at: new Date(),
      previous_version: g.policy_version || "V1",
      new_version: version,
      previous_department_id: g.assigned_department_id || g.department_id || null,
      new_department_id: effectiveDept,
      previous_sla_days: g.sla_days || null,
      new_sla_days: effectiveSlaDays,
      previous_sla_deadline: g.sla_deadline || null,
      new_sla_deadline: newDeadline,
      missing_required_fields: answerCheck.missing,
    };

    g.policy_version = version;
    g.department_id = effectiveDept;
    g.assigned_department_id = effectiveDept;
    g.sla_days = effectiveSlaDays;
    g.sla_deadline = newDeadline;
    g.evidence_mode = normalizedEvidenceMode;
    g.escalation_hours = escHours;
    g.missing_required_fields = [...new Set([...answerCheck.missing, ...answerCheck.invalid])];
    g.sensitive = sensitive;
    g.identity_hiding = identityHiding;
    if (requireReview) {
      g.human_review_required = true;
    }
    g.policy_change_history = Array.isArray(g.policy_change_history)
      ? [...g.policy_change_history, prevRecord]
      : [prevRecord];
    await g.save();
    reevaluatedCount += 1;
  }

  await createAuditLog({
    actor_type: "ADMIN",
    actor_id: actorId,
    action: "POLICY_UPDATE_ACTIVATED",
    entity_type: "POLICY",
    entity_id: version,
    decision_summary: `Activated policy snapshot ${version} and re-evaluated ${reevaluatedCount} open case(s).`,
    action_status: "SUCCESS",
    metadata: {
      checksum,
      reevaluated_open_cases: reevaluatedCount,
      summary: snapshot.summary,
    },
  });

  return {
    success: true,
    idempotent: false,
    version,
    reevaluated_open_cases: reevaluatedCount,
    summary: snapshot.summary,
  };
};

const loadPolicyFolderFromDisk = (folderPath) => {
  const readCsv = (fileName) => {
    const full = path.join(folderPath, fileName);
    if (!fs.existsSync(full)) return "";
    return fs.readFileSync(full, "utf8");
  };
  return {
    departmentsCsv: readCsv("department_directory.csv"),
    categoriesCsv: readCsv("grievance_category_master.csv"),
    localRulesCsv: readCsv("local_rules.csv"),
    fieldsCsv: readCsv("fields.csv"),
  };
};

const getActivePolicyFieldsForCategory = async (categoryId, taluka = "") => {
  const active = await PolicySnapshot.findOne({ is_active: true }).lean();
  if (!active) {
    return {
      version: "V1",
      required_fields: [],
      field_definitions: [],
      evidence_mode: "standard",
      escalation_hours: { supervisor_hours: 24, senior_hours: 12 },
      effective_department_id: null,
      effective_sla_days: null,
    };
  }

  const cat = (active.categories || []).find(
    (c) => String(c.category_id).trim() === String(categoryId || "").trim()
  );
  const rule = (active.local_rules || []).find(
    (r) =>
      String(r.category_id).trim() === String(categoryId || "").trim() &&
      String(r.taluka).trim().toLowerCase() === String(taluka || "").trim().toLowerCase()
  );

  const reqIds = cat
    ? String(cat.required_fields || "")
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const fieldDefs = (active.fields || []).filter((f) =>
    reqIds.includes(String(f.field_id).trim())
  );

  return {
    version: active.version,
    required_fields: reqIds,
    field_definitions: fieldDefs,
    evidence_mode: cat?.evidence_mode || "standard",
    escalation_hours: parseEscalationHours(cat?.escalation_hours),
    effective_department_id: rule?.department_id || cat?.responsible_department_id || null,
    effective_sla_days: Number(rule?.sla_days || cat?.sla_days || 0) || null,
  };
};

module.exports = {
  parseCsvText,
  validatePolicyBundle,
  validateAnswersForRule,
  parseEscalationHours,
  activatePolicySnapshot,
  loadPolicyFolderFromDisk,
  getActivePolicyFieldsForCategory,
};
