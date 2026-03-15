import DataFlow from '../models/DataFlow.js';
import Consent from '../models/Consent.js';
import User from '../models/User.js';
import { syncAutoDataFlow } from '../services/dataFlowBuilderService.js';
import { sanitizeUser } from './userController.js';

const consentStatus = (consent) => {
  if (consent.status === 'revoked') return 'revoked';
  if (new Date(consent.expiresAt).getTime() < Date.now()) return 'expired';
  return consent.status;
};

const addEdge = (edges, edgeId, source, target, entities, status, highRisk = false) => {
  edges.push({
    edgeId,
    source,
    target,
    dataType: `${entities.join(', ')} (${status}${highRisk ? ', high_risk' : ''})`
  });
};

const formatMoney = (value) => {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return '₹0';
  return `₹${number.toLocaleString('en-IN')}`;
};

const inferIfsc = (bankAccount = '') => {
  const digits = String(bankAccount || '').replace(/\D/g, '');
  return `TECH0${digits.slice(-6).padStart(6, '0')}`;
};

const getConsentMap = (consents = []) => {
  const map = {};
  consents.forEach((consent) => {
    map[consent.purpose] = consentStatus(consent);
  });
  return map;
};

const departmentConsentStatus = (departmentKey, purposeStatus) => {
  if (departmentKey === 'marketing' || departmentKey === 'third_party') {
    if (purposeStatus.marketing === 'active' || purposeStatus.profiling === 'active') return 'active';
    if (purposeStatus.marketing === 'revoked' || purposeStatus.profiling === 'revoked') return 'revoked';
    return 'inactive';
  }

  if (departmentKey === 'finance' || departmentKey === 'payroll' || departmentKey === 'bank_api') {
    if (purposeStatus.data_sharing === 'active') return 'active';
    if (purposeStatus.data_sharing === 'revoked') return 'revoked';
    return 'inactive';
  }

  return 'active';
};

const fieldMap = (user) => ({
  name: user.fullName || '—',
  email: user.email || '—',
  phone: user.phone || '—',
  aadhaar: user.aadhaar || '—',
  dob: user.dob || '—',
  address: user.address || '—',
  emergencyContact: user.emergencyContact || '—',
  bloodGroup: user.bloodGroup || '—',
  religion: user.religion || '—',
  salary: formatMoney(user.salary),
  bankAccount: user.bankAccount || '—',
  pan: user.pan || '—',
  upi: user.upi || '—',
  employeeId: user.employeeId || '—',
  jobTitle: user.jobTitle || '—',
  departmentName: user.departmentName || user.department || '—',
  ifsc: inferIfsc(user.bankAccount)
});

const buildPersonalizedNode = ({ nodeId, label, department, fields, values, consentStatus, encrypted, classification }) => {
  const highRisk = label === 'Third Party' || consentStatus === 'revoked' || consentStatus === 'inactive';
  const riskScore = label === 'Third Party' ? 90 : highRisk ? 74 : encrypted ? 25 : 45;

  let riskLevel = 'low';
  if (riskScore >= 70) riskLevel = 'high';
  else if (riskScore >= 40) riskLevel = 'medium';

  return {
    nodeId,
    label,
    department,
    dataHeld: fields,
    fieldValues: fields.map((field) => ({ field, value: values[field] ?? '—' })),
    classification,
    encrypted,
    consentStatus,
    riskScore,
    riskLevel
  };
};

const buildPersonalizedFlow = (user, consents = []) => {
  const values = fieldMap(user);
  const purposeStatus = getConsentMap(consents);

  const nodes = [
    {
      nodeId: 'you',
      label: 'You',
      department: user.departmentName || user.department || 'General',
      userNode: true,
      dataHeld: ['name', 'employeeId', 'departmentName'],
      fieldValues: [
        { field: 'name', value: values.name },
        { field: 'employeeId', value: values.employeeId },
        { field: 'departmentName', value: values.departmentName }
      ],
      classification: 'PII',
      encrypted: true,
      consentStatus: 'active',
      riskScore: 20,
      riskLevel: 'low'
    },
    buildPersonalizedNode({
      nodeId: 'dept-hr',
      label: 'HR',
      department: 'HR',
      fields: ['name', 'email', 'phone', 'aadhaar', 'dob', 'address', 'emergencyContact', 'bloodGroup', 'religion'],
      values,
      consentStatus: departmentConsentStatus('hr', purposeStatus),
      encrypted: true,
      classification: 'Sensitive'
    }),
    buildPersonalizedNode({
      nodeId: 'dept-finance',
      label: 'Finance',
      department: 'Finance',
      fields: ['name', 'salary', 'bankAccount', 'pan', 'upi'],
      values,
      consentStatus: departmentConsentStatus('finance', purposeStatus),
      encrypted: true,
      classification: 'Financial'
    }),
    buildPersonalizedNode({
      nodeId: 'dept-marketing',
      label: 'Marketing',
      department: 'Marketing',
      fields: ['name', 'email', 'phone', 'departmentName'],
      values,
      consentStatus: departmentConsentStatus('marketing', purposeStatus),
      encrypted: false,
      classification: 'PII'
    }),
    buildPersonalizedNode({
      nodeId: 'dept-it',
      label: 'IT',
      department: 'IT',
      fields: ['employeeId', 'jobTitle', 'departmentName', 'email'],
      values,
      consentStatus: departmentConsentStatus('it', purposeStatus),
      encrypted: true,
      classification: 'PII'
    }),
    buildPersonalizedNode({
      nodeId: 'sys-payroll',
      label: 'Payroll',
      department: 'Payroll',
      fields: ['salary', 'bankAccount'],
      values,
      consentStatus: departmentConsentStatus('payroll', purposeStatus),
      encrypted: true,
      classification: 'Financial'
    }),
    buildPersonalizedNode({
      nodeId: 'sys-bank-api',
      label: 'Bank API',
      department: 'Bank API',
      fields: ['bankAccount', 'ifsc'],
      values,
      consentStatus: departmentConsentStatus('bank_api', purposeStatus),
      encrypted: true,
      classification: 'Financial'
    }),
    buildPersonalizedNode({
      nodeId: 'sys-third-party-ads',
      label: 'Third Party',
      department: 'Third Party',
      fields: ['email', 'phone'],
      values,
      consentStatus: departmentConsentStatus('third_party', purposeStatus),
      encrypted: false,
      classification: 'PII'
    })
  ];

  const sharingConsentActive = purposeStatus.marketing === 'active' || purposeStatus.profiling === 'active';

  const edges = [
    { edgeId: 'edge-you-hr', source: 'you', target: 'dept-hr', dataType: 'name, employeeId, departmentName' },
    { edgeId: 'edge-hr-finance', source: 'dept-hr', target: 'dept-finance', dataType: 'name, salary, pan, bank_account' },
    { edgeId: 'edge-hr-marketing', source: 'dept-hr', target: 'dept-marketing', dataType: 'name, email, phone' },
    { edgeId: 'edge-hr-it', source: 'dept-hr', target: 'dept-it', dataType: 'employeeId, jobTitle, departmentName, email' },
    { edgeId: 'edge-finance-payroll', source: 'dept-finance', target: 'sys-payroll', dataType: 'salary, bank_account' },
    { edgeId: 'edge-payroll-bank', source: 'sys-payroll', target: 'sys-bank-api', dataType: 'bank_account, ifsc' },
    {
      edgeId: 'edge-marketing-third-party',
      source: 'dept-marketing',
      target: 'sys-third-party-ads',
      dataType: sharingConsentActive ? 'email, phone' : 'email, phone ⚠️'
    }
  ];

  const riskFields = sharingConsentActive ? [] : ['email', 'phone'];

  return {
    name: 'Your Personal Data Flow',
    userScoped: true,
    userProfile: {
      fullName: user.fullName,
      email: user.email,
      employeeId: user.employeeId,
      departmentName: user.departmentName || user.department || 'General'
    },
    nodes,
    edges,
    riskBanner: {
      type: riskFields.length ? 'high' : 'safe',
      fields: riskFields,
      message: riskFields.length
        ? `⚠️ Your ${riskFields.join(', ')} are being shared with Third Party without your active consent!`
        : '✅ Your data is flowing safely within TechCorp India systems'
    }
  };
};

const buildUserSpecificFlow = (user, consents = []) => {
  const nodes = [
    {
      nodeId: 'dept-hr',
      label: 'HR',
      department: 'HR',
      dataHeld: ['name', 'address', 'aadhaar', user.fullName]
    },
    {
      nodeId: 'dept-finance',
      label: 'Finance',
      department: 'Finance',
      dataHeld: ['salary', 'bank_account', 'pan']
    },
    {
      nodeId: 'sys-payroll',
      label: 'Payroll',
      department: 'Payroll',
      dataHeld: ['salary', 'employee_id']
    },
    {
      nodeId: 'sys-bank-api',
      label: 'Bank API',
      department: 'Bank API',
      dataHeld: ['ifsc', 'upi_id', 'bank_account']
    },
    {
      nodeId: 'dept-marketing',
      label: 'Marketing',
      department: 'Marketing',
      dataHeld: ['email', 'phone', user.email]
    },
    {
      nodeId: 'sys-third-party-ads',
      label: 'Third Party',
      department: 'Third Party',
      dataHeld: ['email', 'phone', 'device_id']
    }
  ];

  const edges = [];

  const statusByPurpose = {};
  consents.forEach((consent) => {
    statusByPurpose[consent.purpose] = consentStatus(consent);
  });

  const activeOrPending = (purpose) => ['active', 'pending'].includes(statusByPurpose[purpose]);

  if (activeOrPending('data_sharing') || activeOrPending('analytics')) {
    addEdge(
      edges,
      'edge-user-hr-finance',
      'dept-hr',
      'dept-finance',
      ['name', 'address', 'salary'],
      statusByPurpose.data_sharing || statusByPurpose.analytics || 'pending'
    );
  }

  if (activeOrPending('notifications') || activeOrPending('analytics')) {
    addEdge(
      edges,
      'edge-user-hr-marketing',
      'dept-hr',
      'dept-marketing',
      ['name', 'email', 'phone'],
      statusByPurpose.notifications || statusByPurpose.analytics || 'pending'
    );
  }

  addEdge(
    edges,
    'edge-user-hr-payroll',
    'dept-hr',
    'sys-payroll',
    ['salary', 'employee_id'],
    activeOrPending('data_sharing') ? statusByPurpose.data_sharing : 'pending'
  );

  addEdge(
    edges,
    'edge-user-payroll-bank',
    'sys-payroll',
    'sys-bank-api',
    ['bank_account', 'ifsc', 'salary'],
    activeOrPending('data_sharing') ? statusByPurpose.data_sharing : 'pending'
  );

  if (activeOrPending('marketing') || activeOrPending('profiling')) {
    addEdge(
      edges,
      'edge-user-marketing-third-party',
      'dept-marketing',
      'sys-third-party-ads',
      ['email', 'phone', 'device_id'],
      statusByPurpose.marketing || statusByPurpose.profiling || 'pending',
      true
    );
  }

  if (!edges.length) {
    addEdge(edges, 'edge-user-default', 'dept-hr', 'dept-marketing', ['name', 'email'], 'pending');
  }

  return {
    name: 'Your Personal Data Flow',
    userScoped: true,
    userProfile: {
      fullName: user.fullName,
      email: user.email
    },
    nodes,
    edges
  };
};

export const getDataFlow = async (req, res, next) => {
  try {
    const flow = await syncAutoDataFlow();
    return res.json(flow);
  } catch (error) {
    next(error);
  }
};

export const getPersonalizedDataFlow = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const sanitizedUser = sanitizeUser(user);
    const consents = await Consent.find({ user: req.user._id }).sort({ updatedAt: -1 });
    const userFlow = buildPersonalizedFlow(sanitizedUser, consents);
    return res.json(userFlow);
  } catch (error) {
    next(error);
  }
};

export const updateDataFlow = async (req, res, next) => {
  try {
    const { nodes, edges } = req.body;
    let flow = await DataFlow.findOne();
    if (!flow) {
      flow = await DataFlow.create({ name: 'Primary Data Flow', nodes: nodes || [], edges: edges || [] });
    } else {
      flow.nodes = nodes || flow.nodes;
      flow.edges = edges || flow.edges;
      await flow.save();
    }

    // TODO: add node validation rules per department policy plugin.
    return res.json(flow);
  } catch (error) {
    next(error);
  }
};

export const regenerateDataFlow = async (req, res, next) => {
  try {
    const flow = await syncAutoDataFlow();
    return res.json(flow);
  } catch (error) {
    next(error);
  }
};
