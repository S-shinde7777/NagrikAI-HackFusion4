
const Grievance = require("../models/Grievance");
const {
  generateAIResponse,
} = require("../config/geminiClient");

const {
  createAuditLog,
} = require("../services/auditService");

const TERMINAL_STATUSES = ["RESOLVED", "REJECTED"];

const analyzePredictiveIntelligence = async ({
  trace_id = null,
} = {}) => {
  const now = new Date();

  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 30);

  const openGrievances = await Grievance.find({
    status: { $nin: TERMINAL_STATUSES },
    citizen_confirmed: true,
  })
    .select(
      "grievance_id category_id priority status sla_deadline createdAt broad_location_taluka broad_location_locality sensitive identity_hiding"
    )
    .lean();

  const recentGrievances = await Grievance.find({
    createdAt: { $gte: thirtyDaysAgo },
    status: { $ne: "DRAFT" },
  })
    .select(
      "grievance_id category_id priority broad_location_taluka broad_location_locality"
    )
    .lean();

  // Calculate SLA and operational risk.
  const riskAlerts = openGrievances.map((item) => {
    const deadline = item.sla_deadline
      ? new Date(item.sla_deadline)
      : null;

    let daysRemaining = null;
    let slaStatus = "NOT_AVAILABLE";
    let riskScore = 0;

    if (deadline && !Number.isNaN(deadline.getTime())) {
      daysRemaining = Math.ceil(
        (deadline.getTime() - now.getTime()) /
          (1000 * 60 * 60 * 24)
      );

      if (daysRemaining < 0) {
        slaStatus = "OVERDUE";
        riskScore = 100;
      } else if (daysRemaining === 0) {
        slaStatus = "DUE_TODAY";
        riskScore = 90;
      } else if (daysRemaining <= 2) {
        slaStatus = "DUE_SOON";
        riskScore = 75;
      } else {
        slaStatus = "WITHIN_SLA";
        riskScore = 20;
      }
    }

    if (item.priority === "URGENT") {
      riskScore = Math.max(riskScore, 90);
    } else if (item.priority === "HIGH") {
      riskScore = Math.max(riskScore, 70);
    } else if (item.priority === "MEDIUM") {
      riskScore = Math.max(riskScore, 40);
    }

    let riskLevel = "LOW";

    if (riskScore >= 90) {
      riskLevel = "CRITICAL";
    } else if (riskScore >= 70) {
      riskLevel = "HIGH";
    } else if (riskScore >= 40) {
      riskLevel = "MEDIUM";
    }

    return {
      grievance_id: item.grievance_id,
      category_id: item.category_id,
      status: item.status,
      priority: item.priority,
      sla_status: slaStatus,
      days_remaining: daysRemaining,
      risk_score: riskScore,
      risk_level: riskLevel,
      protected_record:
        item.sensitive === true ||
        item.identity_hiding === true,
    };
  });

  // Find recurring category and broad-location patterns.
  const patternMap = new Map();

  for (const item of recentGrievances) {
    const category = item.category_id || "UNKNOWN";
    const taluka = item.broad_location_taluka || "UNKNOWN";

    const key = `${category}::${taluka}`;

    if (!patternMap.has(key)) {
      patternMap.set(key, {
        category_id: category,
        broad_location_taluka: taluka,
        complaint_count: 0,
      });
    }

    patternMap.get(key).complaint_count += 1;
  }

  const recurringPatterns = Array.from(
    patternMap.values()
  )
    .filter((item) => item.complaint_count >= 3)
    .sort(
      (a, b) => b.complaint_count - a.complaint_count
    );

  const riskSummary = {
    total_open_grievances: openGrievances.length,
    overdue_count: riskAlerts.filter(
      (item) => item.sla_status === "OVERDUE"
    ).length,
    due_today_count: riskAlerts.filter(
      (item) => item.sla_status === "DUE_TODAY"
    ).length,
    due_soon_count: riskAlerts.filter(
      (item) => item.sla_status === "DUE_SOON"
    ).length,
    high_or_critical_risk_count: riskAlerts.filter(
      (item) =>
        item.risk_level === "HIGH" ||
        item.risk_level === "CRITICAL"
    ).length,
    recurring_pattern_count: recurringPatterns.length,
  };

  // AI receives aggregate data only, not citizen complaint text.
  let intelligenceInsights = {
    summary:
      "Operational risk indicators were calculated from current grievance records.",
    recommendations: [],
    limitations: [
      "Risk scores are operational indicators, not verified predictions.",
      "Recurring patterns do not prove a common cause.",
      "Historical trends cannot guarantee future outcomes.",
    ],
  };

  const aiResult = await generateAIResponse({
    systemInstruction: `
You are the Predictive Intelligence Agent of NagrikAI.

Analyze aggregated civic grievance operational statistics.

RULES:
1. Use only the supplied aggregate statistics.
2. Never invent facts or causes.
3. Do not identify individual citizens.
4. Do not make legal or liability judgments.
5. Do not change grievance statuses.
6. Do not assign or close complaints.
7. Treat recurring patterns as signals requiring investigation.
8. Do not expose private reasoning.
9. Return valid JSON only.

Required JSON:
{
  "summary": "string",
  "recommendations": ["string"],
  "limitations": ["string"]
}
`,
    prompt: `
CURRENT OPERATIONAL STATISTICS:
${JSON.stringify({
  risk_summary: riskSummary,
  recurring_patterns: recurringPatterns,
})}

Provide a concise evidence-based analysis.
Return the required JSON only.
`,
    temperature: 0.1,
  });

  let parsedAI;

  try {
    const cleanResponse = aiResult.text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    parsedAI = JSON.parse(cleanResponse);
  } catch {
    throw new Error(
      "Predictive Intelligence Agent returned invalid JSON."
    );
  }

  if (
    typeof parsedAI.summary !== "string" ||
    !Array.isArray(parsedAI.recommendations) ||
    !parsedAI.recommendations.every(
      (item) => typeof item === "string"
    ) ||
    !Array.isArray(parsedAI.limitations) ||
    !parsedAI.limitations.every(
      (item) => typeof item === "string"
    )
  ) {
    throw new Error(
      "Predictive Intelligence Agent returned an invalid output structure."
    );
  }

  intelligenceInsights = {
    summary: parsedAI.summary,
    recommendations: parsedAI.recommendations,
    limitations: parsedAI.limitations,
  };

  await createAuditLog({
    actor_type: "AI_AGENT",
    action: "PREDICTIVE_INTELLIGENCE_ANALYZED",
    entity_type: "SYSTEM",
    agent_name: "PredictiveIntelligenceAgent",
    model_name: aiResult.model,
    policy_result: "NOT_APPLICABLE",
    decision_summary:
      "Operational SLA risk indicators and recurring grievance patterns were analyzed. No grievance records were modified.",
    trace_id,
    metadata: {
      risk_summary: riskSummary,
      recurring_pattern_count: recurringPatterns.length,
    },
  });

  return {
    generated_at: now,
    analysis_window_days: 30,
    risk_summary: riskSummary,
    risk_alerts: riskAlerts
      .sort((a, b) => b.risk_score - a.risk_score),
    recurring_patterns: recurringPatterns,
    intelligence_insights: intelligenceInsights,
    agent_name: "PredictiveIntelligenceAgent",
    model: aiResult.model,
  };
};

module.exports = {
  analyzePredictiveIntelligence,
};
