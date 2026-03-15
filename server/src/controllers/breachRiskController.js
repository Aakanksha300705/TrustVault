import DataInventory from '../models/DataInventory.js';
import User from '../models/User.js';
import RightsRequest from '../models/RightsRequest.js';
import AuditLog from '../models/AuditLog.js';
import Breach from '../models/Breach.js';
import BreachAlert from '../models/BreachAlert.js';
import { calculateRiskScore, computeDatasetRisk } from '../services/riskScorerService.js';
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

const toActorName = (user) => user?.fullName || user?.email || String(user?._id || 'System');

const createAudit = async ({ actor, action, severity, details, metadata = {} }) => {
  await AuditLog.create({
    actor: toActorName(actor),
    action,
    module: 'breach_risk',
    severity,
    details,
    metadata
  });
};

const statusToSeverity = (status) => {
  if (status === 'critical') return 'critical';
  if (status === 'high_risk') return 'high';
  if (status === 'medium_risk') return 'medium';
  return 'low';
};

export const getBreachRiskReport = async (req, res, next) => {
  try {
    const [inventories, activeBreachCount, allBreaches] = await Promise.all([
      DataInventory.find().sort({ updatedAt: -1 }),
      Breach.countDocuments({ status: 'investigating' }),
      Breach.find().sort({ flaggedAt: -1 }).populate('flaggedBy', 'fullName email').limit(200)
    ]);

    const report = inventories.map((item) => {
      const risk = computeDatasetRisk(item);
      const inventoryBreaches = allBreaches.filter((breach) => String(breach.dataset) === String(item._id));

      return {
        id: item._id,
        datasetName: item.datasetName,
        ownerDepartment: item.ownerDepartment,
        overallClassification: item.overallClassification,
        availableFields: (item.columns || []).map((column) => column.name).filter(Boolean),
        breachFlagged: item.breachFlagged,
        breachStatus: item.breachStatus,
        breachFlaggedAt: item.breachFlaggedAt,
        affectedFields: item.affectedFields || [],
        accessControl: item.accessControl || 'none',
        ...risk,
        severity: statusToSeverity(risk.status),
        breaches: inventoryBreaches.slice(0, 5)
      };
    });

    const orgScore = report.length
      ? Math.round(report.reduce((sum, item) => sum + (item.score || 0), 0) / report.length)
      : 0;

    const summary = {
      critical: report.filter((item) => item.status === 'critical').length,
      medium: report.filter((item) => item.status === 'medium_risk').length,
      compliant: report.filter((item) => item.status === 'compliant' || item.status === 'low_risk').length,
      activeBreaches: activeBreachCount
    };

    return res.json({ orgScore, datasets: report, summary });
  } catch (error) {
    next(error);
  }
};

export const flagBreach = async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const { description, affectedFields = [], severity = 'high' } = req.body;
    if (!String(description || '').trim()) {
      return res.status(400).json({ message: 'description is required' });
    }

    const inventory = await DataInventory.findById(req.params.inventoryId);
    if (!inventory) return res.status(404).json({ message: 'Inventory not found' });

    const affectedUsers = await User.find({
      role: 'end_user',
      $or: [
        { departmentName: inventory.ownerDepartment },
        { department: inventory.ownerDepartment }
      ]
    }).select('_id fullName email');

    const breach = await Breach.create({
      dataset: inventory._id,
      flaggedBy: req.user._id,
      description: String(description).trim(),
      affectedFields: Array.isArray(affectedFields) ? affectedFields : [],
      affectedDepartment: inventory.ownerDepartment,
      severity,
      status: 'investigating',
      affectedUsers: affectedUsers.map((user) => user._id),
      notifiedUsers: affectedUsers.length > 0
    });

    inventory.breachFlagged = true;
    inventory.breachFlaggedAt = new Date();
    inventory.breachFlaggedBy = req.user._id;
    inventory.breachDescription = breach.description;
    inventory.affectedFields = breach.affectedFields;
    inventory.breachStatus = 'investigating';
    await inventory.save();

    if (affectedUsers.length) {
      const alertRows = affectedUsers.map((user) => ({
        user: user._id,
        breach: breach._id,
        affectedFields: breach.affectedFields,
        severity: breach.severity,
        message: `A data breach has been detected for ${inventory.datasetName}. Affected fields: ${(breach.affectedFields || []).join(', ') || 'Unknown'}.`
      }));
      await BreachAlert.insertMany(alertRows);

      await Promise.all(
        affectedUsers.map((user) =>
          createAudit({
            actor: req.user,
            action: 'user_breach_notified',
            severity: 'high',
            details: `Breach alert sent to ${user.fullName} for ${inventory.datasetName}`,
            metadata: { breachId: String(breach._id), userId: String(user._id), inventoryId: String(inventory._id) }
          })
        )
      );
    }

    await createAudit({
      actor: req.user,
      action: 'breach_flagged',
      severity: 'high',
      details: `${req.user.fullName} flagged breach in ${inventory.datasetName}: ${breach.description}`,
      metadata: { breachId: String(breach._id), inventoryId: String(inventory._id), affectedUsers: affectedUsers.length }
    });

    const populated = await Breach.findById(breach._id)
      .populate('dataset', 'datasetName ownerDepartment')
      .populate('flaggedBy', 'fullName email');

    return res.status(201).json({
      ...populated.toObject(),
      affectedUsersNotified: affectedUsers.length
    });
  } catch (error) {
    next(error);
  }
};

export const resolveBreach = async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const { resolutionNote = '' } = req.body;
    const inventory = await DataInventory.findById(req.params.inventoryId);
    if (!inventory) return res.status(404).json({ message: 'Inventory not found' });

    const breach = await Breach.findOne({
      dataset: inventory._id,
      status: 'investigating'
    }).sort({ flaggedAt: -1 });

    if (!breach) {
      return res.status(404).json({ message: 'No active breach found for this dataset' });
    }

    breach.status = 'resolved';
    breach.resolvedAt = new Date();
    breach.resolvedBy = req.user._id;
    breach.resolutionNote = String(resolutionNote || '').trim();
    await breach.save();

    inventory.breachFlagged = false;
    inventory.breachStatus = 'resolved';
    await inventory.save();

    if (breach.affectedUsers?.length) {
      await BreachAlert.insertMany(
        breach.affectedUsers.map((userId) => ({
          user: userId,
          breach: breach._id,
          affectedFields: breach.affectedFields,
          severity: 'low',
          message: `Breach issue for ${inventory.datasetName} has been resolved. ${breach.resolutionNote || ''}`
        }))
      );
    }

    await createAudit({
      actor: req.user,
      action: 'breach_resolved',
      severity: 'medium',
      details: `${req.user.fullName} resolved breach in ${inventory.datasetName}: ${breach.resolutionNote || 'Resolved'}`,
      metadata: { breachId: String(breach._id), inventoryId: String(inventory._id) }
    });

    return res.json(breach);
  } catch (error) {
    next(error);
  }
};

export const applyRiskFix = async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const inventory = await DataInventory.findById(req.params.inventoryId);
    if (!inventory) return res.status(404).json({ message: 'Inventory not found' });

    const oldRisk = calculateRiskScore(inventory);

    const { encryptionEnabled, accessControl, consentCoveragePercent } = req.body;
    if (typeof encryptionEnabled === 'boolean') inventory.encryptionEnabled = encryptionEnabled;
    if (['none', 'basic', 'strict'].includes(accessControl)) inventory.accessControl = accessControl;
    if (consentCoveragePercent !== undefined) inventory.consentCoveragePercent = Number(consentCoveragePercent);

    await inventory.save();

    const newRisk = calculateRiskScore(inventory);

    await createAudit({
      actor: req.user,
      action: 'risk_fixed',
      severity: 'low',
      details: `${req.user.fullName} updated risk controls for ${inventory.datasetName}. Score: ${oldRisk.score} → ${newRisk.score}`,
      metadata: {
        inventoryId: String(inventory._id),
        oldScore: oldRisk.score,
        newScore: newRisk.score
      }
    });

    return res.json({
      inventory,
      risk: computeDatasetRisk(inventory),
      oldScore: oldRisk.score,
      newScore: newRisk.score
    });
  } catch (error) {
    next(error);
  }
};

export const getUserBreachAlerts = async (req, res, next) => {
  try {
    const targetUserId = String(req.params.userId);
    if (req.user.role === 'end_user' && String(req.user._id) !== targetUserId) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const user = await User.findById(targetUserId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const alerts = await BreachAlert.find({ user: targetUserId, isDismissed: false })
      .populate({
        path: 'breach',
        populate: [
          { path: 'dataset', select: 'datasetName ownerDepartment breachStatus' },
          { path: 'flaggedBy', select: 'fullName email' }
        ]
      })
      .sort({ createdAt: -1 });

    const activeAlerts = alerts.filter((alert) => alert.breach?.status === 'investigating');

    const userDepartment = user.departmentName || user.department;
    const deptDatasets = await DataInventory.find({ ownerDepartment: userDepartment });
    const systems = deptDatasets
      .map((dataset) => {
        const fields = (dataset.columns || [])
          .map((column) => {
            const resolvedFieldKey = resolveUserFieldKey(column.name);
            if (!resolvedFieldKey) return null;

            const userValue = user?.[resolvedFieldKey];
            if (!hasValue(userValue)) return null;

            const encrypted = isUserFieldEncrypted(user, resolvedFieldKey);

            return {
              field: column.name,
              key: resolvedFieldKey,
              encrypted,
              encryptedAtRestRequired: ENCRYPTED_AT_REST_FIELDS.has(resolvedFieldKey)
            };
          })
          .filter(Boolean);

        if (!fields.length) return null;

        return {
          id: dataset._id,
          datasetName: dataset.datasetName,
          ownerDepartment: dataset.ownerDepartment,
          encryptionEnabled: fields.every((field) => field.encrypted),
          fields
        };
      })
      .filter(Boolean);

    const atRiskFields = [...new Set(
      systems
        .flatMap((system) => system.fields)
        .filter((field) => field.encryptedAtRestRequired && !field.encrypted)
        .map((field) => field.field)
    )];

    let banner = {
      level: 'safe',
      title: '✅ Your Data Is Protected',
      message: 'All systems storing your personal data are compliant and encrypted.',
      affectedFields: []
    };

    let state = 'all_safe';

    if (activeAlerts.length) {
      state = 'active_breach';
      banner = {
        level: 'critical',
        title: '🔴 Security Alert — Data Breach Detected',
        message: `A breach affecting your ${(activeAlerts[0]?.affectedFields || []).join(', ') || 'personal data'} was detected on ${activeAlerts[0]?.breach?.flaggedAt ? new Date(activeAlerts[0].breach.flaggedAt).toLocaleDateString() : 'recently'}. Status: Investigating`,
        affectedFields: activeAlerts[0]?.affectedFields || [],
        detectedAt: activeAlerts[0]?.breach?.flaggedAt || null
      };
    } else if (atRiskFields.length) {
      state = 'risk_notice';
      banner = {
        level: 'warning',
        title: '⚠️ Data Risk Notice',
        message: 'Some of your personal data is stored in systems that are not fully encrypted.',
        affectedFields: atRiskFields
      };
    }

    return res.json({
      state,
      banner,
      systems,
      alerts: activeAlerts,
      totalAlerts: alerts.length
    });
  } catch (error) {
    next(error);
  }
};

export const submitBreachConcernRequest = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { affectedFields = [] } = req.body;

    const text = `I am concerned about the recent data breach affecting my ${Array.isArray(affectedFields) && affectedFields.length ? affectedFields.join(', ') : 'personal data'}. Please provide details about how my data was affected.`;

    const request = await RightsRequest.create({
      user: userId,
      requestText: text,
      type: 'access',
      status: 'pending',
      aiConfidence: 95,
      autoProcess: false,
      slaDeadline: new Date(Date.now() + 72 * 60 * 60 * 1000),
      slaStatus: 'on_track'
    });

    return res.status(201).json(request);
  } catch (error) {
    next(error);
  }
};
