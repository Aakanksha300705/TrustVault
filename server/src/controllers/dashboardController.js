import DataInventory from '../models/DataInventory.js';
import RightsRequest from '../models/RightsRequest.js';
import AuditLog from '../models/AuditLog.js';
import User from '../models/User.js';
import Breach from '../models/Breach.js';
import BreachAlert from '../models/BreachAlert.js';
import { computeDatasetRisk, computeComplianceHealthScore } from '../services/riskScorerService.js';
import { isEncrypted } from '../utils/encryption.js';

const normalizeField = (value = '') => String(value).toLowerCase().replace(/[^a-z0-9]/g, '');

const USER_FIELD_MAP = {
  fullname: 'fullName',
  name: 'fullName',
  email: 'email',
  phone: 'phone',
  mobilenumber: 'phone',
  aadhaar: 'aadhaar',
  aadhar: 'aadhaar',
  dob: 'dob',
  dateofbirth: 'dob',
  address: 'address',
  pan: 'pan',
  salary: 'salary',
  bankaccount: 'bankAccount',
  bankacc: 'bankAccount',
  upi: 'upi',
  bloodgroup: 'bloodGroup',
  religion: 'religion',
  emergencycontact: 'emergencyContact',
  employeeid: 'employeeId',
  jobtitle: 'jobTitle',
  departmentname: 'departmentName',
  department: 'department'
};

const ENCRYPTED_AT_REST_FIELDS = new Set(['aadhaar', 'pan', 'bankAccount']);

const resolveUserFieldKey = (rawFieldName = '') => {
  const normalized = normalizeField(rawFieldName);
  return USER_FIELD_MAP[normalized] || null;
};

const hasValue = (value) => value !== undefined && value !== null && String(value).trim() !== '';

const isUserFieldEncrypted = (user, fieldKey) => {
  if (!ENCRYPTED_AT_REST_FIELDS.has(fieldKey)) return true;
  const value = user?.[fieldKey];
  if (!hasValue(value)) return true;
  return isEncrypted(value);
};

export const getDashboardSummary = async (req, res, next) => {
  try {
    if (req.user.role === 'end_user') {
      const [user, alerts, deptDatasets] = await Promise.all([
        User.findById(req.user._id).select('department departmentName'),
        BreachAlert.find({ user: req.user._id, isDismissed: false })
          .populate({ path: 'breach', populate: { path: 'dataset', select: 'datasetName breachStatus' } })
          .sort({ createdAt: -1 }),
        DataInventory.find({
          ownerDepartment: req.user.departmentName || req.user.department
        })
      ]);

      const activeAlerts = alerts.filter((item) => item.breach?.status === 'investigating');
      const atRiskFields = [...new Set(
        deptDatasets
          .flatMap((dataset) => (dataset.columns || []))
          .map((column) => {
            const fieldKey = resolveUserFieldKey(column.name);
            if (!fieldKey || !ENCRYPTED_AT_REST_FIELDS.has(fieldKey)) return null;
            if (!hasValue(user?.[fieldKey])) return null;
            return isUserFieldEncrypted(user, fieldKey) ? null : column.name;
          })
          .filter(Boolean)
      )];

      let breachBanner = {
        level: 'safe',
        title: '✅ Your Data Is Protected',
        message: 'All systems storing your personal data are compliant and encrypted.',
        affectedFields: []
      };

      if (activeAlerts.length) {
        breachBanner = {
          level: 'critical',
          title: '🔴 SECURITY ALERT',
          message: 'A data breach has been detected that may affect your personal information.',
          affectedFields: activeAlerts[0].affectedFields || []
        };
      } else if (atRiskFields.length) {
        breachBanner = {
          level: 'warning',
          title: '⚠️ Data Risk Notice',
          message: 'Some of your personal data is stored in systems that are not fully encrypted.',
          affectedFields: atRiskFields
        };
      }

      return res.json({
        mode: 'end_user',
        breachBanner,
        alerts: activeAlerts,
        totalAlerts: alerts.length,
        userDepartment: user?.departmentName || user?.department || req.user.departmentName || req.user.department
      });
    }

    const [inventories, pendingRequests, recentAuditLogs, todayAutoRows, manualAttentionRows, slaRows] = await Promise.all([
      DataInventory.find().sort({ createdAt: -1 }),
      RightsRequest.find({ status: 'pending' }).populate('user', 'fullName email').limit(10),
      AuditLog.find().sort({ createdAt: -1 }).limit(20),
      RightsRequest.find({
        status: 'auto_approved',
        autoProcessedAt: {
          $gte: new Date(new Date().setHours(0, 0, 0, 0)),
          $lte: new Date(new Date().setHours(23, 59, 59, 999))
        }
      }),
      RightsRequest.find({
        status: 'pending',
        $or: [
          { type: 'delete' },
          { type: 'correct', aiConfidence: { $lte: 85 } }
        ]
      }).select('type aiConfidence slaDeadline slaStatus'),
      RightsRequest.find({ status: 'pending' }).select('slaStatus')
    ]);

    const activeBreaches = await Breach.countDocuments({ status: 'investigating' });

    const riskEntries = inventories.map((item) => ({
      datasetName: item.datasetName,
      id: item._id,
      ...computeDatasetRisk(item)
    }));

    const highRiskCount = riskEntries.filter((entry) => entry.score >= 70).length;
    const healthScore = computeComplianceHealthScore({
      pendingRequests: pendingRequests.length,
      highRiskDatasets: highRiskCount,
      totalDatasets: inventories.length
    });

    const riskIndicator = healthScore >= 75 ? 'green' : healthScore >= 45 ? 'yellow' : 'red';

    const complianceAverage = riskEntries.length
      ? Math.round(riskEntries.reduce((sum, row) => sum + row.score, 0) / riskEntries.length)
      : 0;

    const breachOverview = {
      overallComplianceScore: complianceAverage,
      criticalDatasets: riskEntries.filter((item) => item.status === 'critical').length,
      activeBreaches
    };

    const autoProcessedToday = {
      access: todayAutoRows.filter((row) => row.type === 'access').length,
      portability: todayAutoRows.filter((row) => row.type === 'portability').length,
      correct: todayAutoRows.filter((row) => row.type === 'correct').length
    };

    const needsAttention = {
      deletePending: manualAttentionRows.filter((row) => row.type === 'delete').length,
      correctPendingLowConfidence: manualAttentionRows.filter((row) => row.type === 'correct').length,
      rows: manualAttentionRows
    };

    const slaStatus = {
      overdue: slaRows.filter((row) => row.slaStatus === 'overdue').length,
      dueSoon: slaRows.filter((row) => row.slaStatus === 'due_soon').length,
      onTrack: slaRows.filter((row) => row.slaStatus === 'on_track').length
    };

    return res.json({
      healthScore,
      riskIndicator,
      pendingRequests,
      riskEntries,
      recentAuditLogs,
      autoProcessedToday,
      needsAttention,
      slaStatus,
      breachOverview,
      mode: 'admin'
    });
  } catch (error) {
    next(error);
  }
};
