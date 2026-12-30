const Grievance = require("../models/Grievance");
const Category = require("../models/Category");
const Department = require("../models/Department");
const WorkOrder = require("../models/WorkOrder");

const { getSLAStatus } = require("../services/slaService");

const ACTIVE_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "REOPENED",
];

const PUBLIC_GRIEVANCE_FILTER = {
  citizen_confirmed: true,
  sensitive: { $ne: true },
  identity_hiding: { $ne: true },
  status: { $ne: "DRAFT" },
};

const getPublicDashboard = async (req, res) => {
  try {
    const currentDate = new Date();

    const [
      totalGrievances,
      pendingGrievances,
      resolvedGrievances,
      rejectedGrievances,
      statusGroups,
      categoryGroups,
      departmentGroups,
      activeGrievances,
      workOrderGroups,
      categories,
      departments,
    ] = await Promise.all([
      Grievance.countDocuments(PUBLIC_GRIEVANCE_FILTER),

      Grievance.countDocuments({
        ...PUBLIC_GRIEVANCE_FILTER,
        status: { $in: ACTIVE_STATUSES },
      }),

      Grievance.countDocuments({
        ...PUBLIC_GRIEVANCE_FILTER,
        status: "RESOLVED",
      }),

      Grievance.countDocuments({
        ...PUBLIC_GRIEVANCE_FILTER,
        status: "REJECTED",
      }),

      Grievance.aggregate([
        { $match: PUBLIC_GRIEVANCE_FILTER },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),

      Grievance.aggregate([
        {
          $match: {
            ...PUBLIC_GRIEVANCE_FILTER,
            category_id: { $ne: null },
          },
        },
        {
          $group: {
            _id: "$category_id",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      Grievance.aggregate([
        {
          $match: {
            ...PUBLIC_GRIEVANCE_FILTER,
            $or: [
              { assigned_department_id: { $ne: null } },
              { department_id: { $ne: null } },
            ],
          },
        },
        {
          $group: {
            _id: {
              $ifNull: [
                "$assigned_department_id",
                "$department_id",
              ],
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      Grievance.find({
        ...PUBLIC_GRIEVANCE_FILTER,
        status: { $in: ACTIVE_STATUSES },
      })
        .select("sla_deadline")
        .lean(),

      WorkOrder.aggregate([
        { $match: { is_mock: true } },
        {
          $lookup: {
            from: "grievances",
            let: { workOrderGrievanceId: "$grievance_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: [
                      "$grievance_id",
                      "$$workOrderGrievanceId",
                    ],
                  },
                  ...PUBLIC_GRIEVANCE_FILTER,
                },
              },
              { $project: { _id: 1 } },
            ],
            as: "eligibleGrievance",
          },
        },
        {
          $match: {
            "eligibleGrievance.0": { $exists: true },
          },
        },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),

      Category.find()
        .select("category_id category")
        .lean(),

      Department.find()
        .select("department_id department_name")
        .lean(),
    ]);

    // Build SLA summary without creating or modifying alerts.
    const slaSummary = {
      total: activeGrievances.length,
      overdue: 0,
      due_today: 0,
      due_soon: 0,
      within_sla: 0,
      not_available: 0,
    };

    activeGrievances.forEach((grievance) => {
      const slaStatus = getSLAStatus(
        grievance.sla_deadline,
        currentDate,
      );

      if (slaStatus === "OVERDUE") {
        slaSummary.overdue++;
      } else if (slaStatus === "DUE_TODAY") {
        slaSummary.due_today++;
      } else if (slaStatus === "DUE_SOON") {
        slaSummary.due_soon++;
      } else if (slaStatus === "WITHIN_SLA") {
        slaSummary.within_sla++;
      } else {
        slaSummary.not_available++;
      }
    });

    const categoryMap = new Map(
      categories.map((category) => [
        category.category_id,
        category.category,
      ]),
    );

    const departmentMap = new Map(
      departments.map((department) => [
        department.department_id,
        department.department_name,
      ]),
    );

    const categoryDistribution = categoryGroups.map((item) => ({
      category_id: item._id,
      category: categoryMap.get(item._id) || "Other",
      count: item.count,
    }));

    const departmentWorkload = departmentGroups.map((item) => ({
      department_id: item._id,
      department: departmentMap.get(item._id) || "Other",
      count: item.count,
    }));

    const workOrderSummary = {
      is_demo_data: true,
      total: workOrderGroups.reduce(
        (sum, item) => sum + item.count,
        0,
      ),
      by_status: workOrderGroups.map((item) => ({
        status: item._id,
        count: item.count,
      })),
    };

    const statusDistribution = statusGroups.map((item) => ({
      status: item._id,
      count: item.count,
    }));

    const resolutionRate =
      totalGrievances - rejectedGrievances > 0
        ? Number(
            (
              (resolvedGrievances /
                (totalGrievances - rejectedGrievances)) *
              100
            ).toFixed(2),
          )
        : 0;

    return res.status(200).json({
      success: true,
      message: "Public dashboard data fetched successfully.",
      generated_at: currentDate,
      data: {
        overview: {
          total_grievances: totalGrievances,
          pending_grievances: pendingGrievances,
          resolved_grievances: resolvedGrievances,
          rejected_grievances: rejectedGrievances,
          resolution_rate_percent: resolutionRate,
        },
        status_distribution: statusDistribution,
        category_distribution: categoryDistribution,
        department_workload: departmentWorkload,
        sla_summary: slaSummary,
        work_order_summary: workOrderSummary,
        privacy: {
          citizen_confirmation_required: true,
          sensitive_records_excluded: true,
          identity_hidden_records_excluded: true,
          personal_information_exposed: false,
        },
      },
    });
  } catch (error) {
    console.error("Public dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch public dashboard data.",
    });
  }
};

module.exports = {
  getPublicDashboard,
};