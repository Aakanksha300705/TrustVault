import bcrypt from 'bcryptjs';
import dayjs from 'dayjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import DataInventory from '../models/DataInventory.js';
import Consent from '../models/Consent.js';
import RightsRequest from '../models/RightsRequest.js';
import AuditLog from '../models/AuditLog.js';
import DataFlow from '../models/DataFlow.js';

const seed = async () => {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    DataInventory.deleteMany({}),
    Consent.deleteMany({}),
    RightsRequest.deleteMany({}),
    AuditLog.deleteMany({}),
    DataFlow.deleteMany({})
  ]);

  const users = await User.insertMany([
    {
      fullName: 'Aarav Mehta',
      email: 'admin@datashield.in',
      password: await bcrypt.hash('Admin@123', 10),
      role: 'admin',
      department: 'Compliance'
    },
    {
      fullName: 'Priya Nair',
      email: 'officer@datashield.in',
      password: await bcrypt.hash('Officer@123', 10),
      role: 'data_officer',
      department: 'Data Governance'
    },
    {
      fullName: 'Rohan Verma',
      email: 'user@datashield.in',
      password: await bcrypt.hash('User@123', 10),
      role: 'end_user',
      department: 'Customer'
    }
  ]);

  const inventorySeed = [
    ['Customer Profiles', 'pii', false, 78],
    ['KYC Documents', 'sensitive', true, 85],
    ['Payroll Ledger', 'financial', true, 72],
    ['Marketing Leads', 'pii', false, 60],
    ['Support Tickets', 'non_personal', true, 90],
    ['Transaction History', 'financial', false, 65],
    ['Medical Claims', 'sensitive', true, 80],
    ['Employee Master', 'pii', true, 88],
    ['Fraud Signals', 'non_personal', true, 45],
    ['Vendor Banking', 'financial', false, 55]
  ];

  await DataInventory.insertMany(
    inventorySeed.map(([datasetName, overallClassification, encryptionEnabled, consentCoveragePercent]) => ({
      datasetName,
      ownerDepartment: 'Data Governance',
      sourceType: 'manual',
      overallClassification,
      encryptionEnabled,
      consentCoveragePercent,
      columns: [
        { name: 'record_id', type: 'string', classification: 'non_personal' },
        { name: 'subject_id', type: 'string', classification: overallClassification }
      ]
    }))
  );

  await Consent.insertMany([
    {
      user: users[2]._id,
      purpose: 'Personalized recommendations',
      status: 'active',
      grantedAt: dayjs().subtract(20, 'day').toDate(),
      expiresAt: dayjs().add(10, 'day').toDate()
    },
    {
      user: users[2]._id,
      purpose: 'KYC verification',
      status: 'active',
      grantedAt: dayjs().subtract(80, 'day').toDate(),
      expiresAt: dayjs().add(25, 'day').toDate()
    },
    {
      user: users[2]._id,
      purpose: 'Marketing communication',
      status: 'active',
      grantedAt: dayjs().subtract(50, 'day').toDate(),
      expiresAt: dayjs().add(45, 'day').toDate()
    },
    {
      user: users[2]._id,
      purpose: 'Fraud detection',
      status: 'active',
      grantedAt: dayjs().subtract(10, 'day').toDate(),
      expiresAt: dayjs().add(5, 'day').toDate()
    },
    {
      user: users[2]._id,
      purpose: 'Credit scoring',
      status: 'active',
      grantedAt: dayjs().subtract(15, 'day').toDate(),
      expiresAt: dayjs().add(90, 'day').toDate()
    }
  ]);

  await RightsRequest.insertMany([
    {
      user: users[2]._id,
      requestText: 'I want a copy of all my personal data.',
      requestType: 'access',
      departmentQueue: 'Data Governance',
      status: 'pending'
    },
    {
      user: users[2]._id,
      requestText: 'Please update my address on file.',
      requestType: 'correct',
      departmentQueue: 'Customer Operations',
      status: 'pending'
    },
    {
      user: users[2]._id,
      requestText: 'Delete my marketing profile data.',
      requestType: 'delete',
      departmentQueue: 'Security & Compliance',
      status: 'pending'
    }
  ]);

  const severities = ['low', 'medium', 'high'];
  const modules = ['auth', 'consent', 'rights_request', 'data_discovery', 'dashboard'];
  const logs = Array.from({ length: 20 }).map((_, index) => ({
    actor: index % 2 === 0 ? 'Aarav Mehta' : 'Priya Nair',
    action: `Compliance action ${index + 1}`,
    module: modules[index % modules.length],
    severity: severities[index % severities.length],
    metadata: { ticketId: `DS-${1000 + index}` },
    createdAt: dayjs().subtract(index, 'hour').toDate(),
    updatedAt: dayjs().subtract(index, 'hour').toDate()
  }));

  await AuditLog.insertMany(logs);

  await DataFlow.create({
    name: 'Primary Data Flow',
    nodes: [
      { nodeId: 'n-1', label: 'Web Portal', department: 'CX', dataHeld: ['Profile', 'Contact'] },
      { nodeId: 'n-2', label: 'CRM', department: 'Sales', dataHeld: ['Leads', 'KYC'] },
      { nodeId: 'n-3', label: 'Payments', department: 'Finance', dataHeld: ['UPI', 'Bank Account'] }
    ],
    edges: [
      { edgeId: 'e-1', source: 'n-1', target: 'n-2', dataType: 'PII' },
      { edgeId: 'e-2', source: 'n-2', target: 'n-3', dataType: 'Financial' }
    ]
  });

  console.log('Seed complete');
  await mongoose.disconnect();
};

seed().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
