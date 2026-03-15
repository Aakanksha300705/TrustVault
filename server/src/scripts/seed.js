import dotenv from 'dotenv';

dotenv.config();

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

import User from '../models/User.js';
import DataInventory from '../models/DataInventory.js';
import Consent from '../models/Consent.js';
import RightsRequest from '../models/RightsRequest.js';
import AuditLog from '../models/AuditLog.js';
import DataFlow from '../models/DataFlow.js';
import RefreshToken from '../models/RefreshToken.js';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const addMonths = (date, months) => {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
};

const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const randomDateInPastDays = (days) => {
  const now = Date.now();
  const start = now - days * DAY_IN_MS;
  return new Date(start + Math.random() * (now - start));
};

const capitalizePurpose = (purpose) =>
  String(purpose)
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const userDefinitions = [
  {
    fullName: 'Anushka Ghodekar',
    email: 'anushka@techcorp.in',
    rawPassword: 'Admin@123',
    role: 'admin',
    department: 'Management',
    phone: '9876540001',
    aadhaar: '0000-0000-0001',
    dob: '10/02/1990',
    address: 'Pune, Maharashtra',
    pan: 'ABCPA0001F',
    salary: 120000,
    bankAccount: '9001234567890000',
    upi: 'anushka@upi',
    bloodGroup: 'A+',
    religion: 'Hindu',
    emergencyContact: '9876540002',
    employeeId: 'EMP000',
    jobTitle: 'Chief Privacy Officer',
    departmentName: 'Management'
  },
  {
    fullName: 'Rahul Mehta',
    email: 'rahul@techcorp.in',
    rawPassword: 'Officer@123',
    role: 'data_officer',
    department: 'HR',
    phone: '9876540002',
    aadhaar: '0000-0000-0002',
    dob: '15/06/1988',
    address: 'Mumbai, Maharashtra',
    pan: 'ABCPR0002F',
    salary: 85000,
    bankAccount: '9001234567890100',
    upi: 'rahul@upi',
    bloodGroup: 'O+',
    religion: 'Hindu',
    emergencyContact: '9876540003',
    employeeId: 'EMP100',
    jobTitle: 'HR Data Officer',
    departmentName: 'HR'
  },
  {
    fullName: 'Aakanksha Singh',
    email: 'aakan@techcorp.in',
    rawPassword: 'Officer@123',
    role: 'data_officer',
    department: 'Finance',
    phone: '9876540003',
    aadhaar: '0000-0000-0003',
    dob: '22/09/1991',
    address: 'Pune, Maharashtra',
    pan: 'ABCPA0003F',
    salary: 90000,
    bankAccount: '9001234567890200',
    upi: 'aakan@upi',
    bloodGroup: 'B+',
    religion: 'Hindu',
    emergencyContact: '9876540004',
    employeeId: 'EMP200',
    jobTitle: 'Finance Data Officer',
    departmentName: 'Finance'
  },
  {
    fullName: 'Arjun Desai',
    email: 'arjun@techcorp.in',
    rawPassword: 'Officer@123',
    role: 'data_officer',
    department: 'Marketing',
    phone: '9876540004',
    aadhaar: '0000-0000-0004',
    dob: '05/03/1989',
    address: 'Ahmedabad, Gujarat',
    pan: 'ABCPA0004F',
    salary: 88000,
    bankAccount: '9001234567890300',
    upi: 'arjun@upi',
    bloodGroup: 'A-',
    religion: 'Hindu',
    emergencyContact: '9876540005',
    employeeId: 'EMP300',
    jobTitle: 'Marketing Data Officer',
    departmentName: 'Marketing'
  },
  {
    fullName: 'Arya Vinod',
    email: 'arya@techcorp.in',
    rawPassword: 'Arya@123',
    role: 'end_user',
    department: 'HR',
    phone: '9876541001',
    aadhaar: '1111-2222-3001',
    dob: '15/05/1998',
    address: 'Pune, Maharashtra',
    pan: 'ABCPA1001F',
    salary: 45000,
    bankAccount: '9001234567890001',
    upi: 'arya@upi',
    bloodGroup: 'O+',
    religion: 'Hindu',
    emergencyContact: '9876541002',
    employeeId: 'EMP001',
    jobTitle: 'Software Engineer',
    departmentName: 'HR'
  },
  {
    fullName: 'Sneha Patil',
    email: 'sneha@techcorp.in',
    rawPassword: 'Sneha@123',
    role: 'end_user',
    department: 'HR',
    phone: '9876541002',
    aadhaar: '1111-2222-3002',
    dob: '22/08/1995',
    address: 'Mumbai, Maharashtra',
    pan: 'ABCPS1002F',
    salary: 52000,
    bankAccount: '9001234567890002',
    upi: 'sneha@upi',
    bloodGroup: 'A+',
    religion: 'Hindu',
    emergencyContact: '9876541003',
    employeeId: 'EMP002',
    jobTitle: 'HR Executive',
    departmentName: 'HR'
  },
  {
    fullName: 'Rohan Kulkarni',
    email: 'rohan@techcorp.in',
    rawPassword: 'Rohan@123',
    role: 'end_user',
    department: 'HR',
    phone: '9876541003',
    aadhaar: '1111-2222-3003',
    dob: '10/03/1993',
    address: 'Nashik, Maharashtra',
    pan: 'ABCPR1003F',
    salary: 48000,
    bankAccount: '9001234567890003',
    upi: 'rohan@upi',
    bloodGroup: 'B+',
    religion: 'Hindu',
    emergencyContact: '9876541004',
    employeeId: 'EMP003',
    jobTitle: 'HR Manager',
    departmentName: 'HR'
  },
  {
    fullName: 'Meera Joshi',
    email: 'meera@techcorp.in',
    rawPassword: 'Meera@123',
    role: 'end_user',
    department: 'HR',
    phone: '9876541004',
    aadhaar: '1111-2222-3004',
    dob: '05/11/1997',
    address: 'Nagpur, Maharashtra',
    pan: 'ABCPM1004F',
    salary: 41000,
    bankAccount: '9001234567890004',
    upi: 'meera@upi',
    bloodGroup: 'AB+',
    religion: 'Jain',
    emergencyContact: '9876541005',
    employeeId: 'EMP004',
    jobTitle: 'HR Analyst',
    departmentName: 'HR'
  },
  {
    fullName: 'Vikram Nair',
    email: 'vikram@techcorp.in',
    rawPassword: 'Vikram@123',
    role: 'end_user',
    department: 'HR',
    phone: '9876541005',
    aadhaar: '1111-2222-3005',
    dob: '18/07/1992',
    address: 'Kochi, Kerala',
    pan: 'ABCPV1005F',
    salary: 55000,
    bankAccount: '9001234567890005',
    upi: 'vikram@upi',
    bloodGroup: 'O-',
    religion: 'Hindu',
    emergencyContact: '9876541006',
    employeeId: 'EMP005',
    jobTitle: 'Backend Developer',
    departmentName: 'HR'
  },
  {
    fullName: 'Pooja Iyer',
    email: 'pooja@techcorp.in',
    rawPassword: 'Pooja@123',
    role: 'end_user',
    department: 'Finance',
    phone: '9876541006',
    aadhaar: '1111-2222-3006',
    dob: '30/01/1996',
    address: 'Chennai, Tamil Nadu',
    pan: 'ABCPP1006F',
    salary: 47000,
    bankAccount: '9001234567890006',
    upi: 'pooja@upi',
    bloodGroup: 'A-',
    religion: 'Hindu',
    emergencyContact: '9876541007',
    employeeId: 'EMP006',
    jobTitle: 'Finance Analyst',
    departmentName: 'Finance'
  },
  {
    fullName: 'Karan Malhotra',
    email: 'karan@techcorp.in',
    rawPassword: 'Karan@123',
    role: 'end_user',
    department: 'Finance',
    phone: '9876541007',
    aadhaar: '1111-2222-3007',
    dob: '14/09/1994',
    address: 'Delhi',
    pan: 'ABCPK1007F',
    salary: 60000,
    bankAccount: '9001234567890007',
    upi: 'karan@upi',
    bloodGroup: 'B-',
    religion: 'Sikh',
    emergencyContact: '9876541008',
    employeeId: 'EMP007',
    jobTitle: 'Finance Manager',
    departmentName: 'Finance'
  },
  {
    fullName: 'Divya Reddy',
    email: 'divya@techcorp.in',
    rawPassword: 'Divya@123',
    role: 'end_user',
    department: 'Finance',
    phone: '9876541008',
    aadhaar: '1111-2222-3008',
    dob: '25/04/1999',
    address: 'Hyderabad, Telangana',
    pan: 'ABCPD1008F',
    salary: 43000,
    bankAccount: '9001234567890008',
    upi: 'divya@upi',
    bloodGroup: 'O+',
    religion: 'Hindu',
    emergencyContact: '9876541009',
    employeeId: 'EMP008',
    jobTitle: 'Accountant',
    departmentName: 'Finance'
  },
  {
    fullName: 'Amit Sharma',
    email: 'amit@techcorp.in',
    rawPassword: 'Amit@123',
    role: 'end_user',
    department: 'Finance',
    phone: '9876541009',
    aadhaar: '1111-2222-3009',
    dob: '08/12/1991',
    address: 'Jaipur, Rajasthan',
    pan: 'ABCPA1009F',
    salary: 58000,
    bankAccount: '9001234567890009',
    upi: 'amit@upi',
    bloodGroup: 'A+',
    religion: 'Hindu',
    emergencyContact: '9876541010',
    employeeId: 'EMP009',
    jobTitle: 'Senior Accountant',
    departmentName: 'Finance'
  },
  {
    fullName: 'Nisha Gupta',
    email: 'nisha@techcorp.in',
    rawPassword: 'Nisha@123',
    role: 'end_user',
    department: 'Marketing',
    phone: '9876541010',
    aadhaar: '1111-2222-3010',
    dob: '19/06/1997',
    address: 'Lucknow, Uttar Pradesh',
    pan: 'ABCPN1010F',
    salary: 44000,
    bankAccount: '9001234567890010',
    upi: 'nisha@upi',
    bloodGroup: 'AB-',
    religion: 'Hindu',
    emergencyContact: '9876541011',
    employeeId: 'EMP010',
    jobTitle: 'Marketing Executive',
    departmentName: 'Marketing'
  },
  {
    fullName: 'Siddharth Rao',
    email: 'sid@techcorp.in',
    rawPassword: 'Sid@123',
    role: 'end_user',
    department: 'Marketing',
    phone: '9876541011',
    aadhaar: '1111-2222-3011',
    dob: '03/02/1995',
    address: 'Bengaluru, Karnataka',
    pan: 'ABCPS1011F',
    salary: 62000,
    bankAccount: '9001234567890011',
    upi: 'sid@upi',
    bloodGroup: 'B+',
    religion: 'Hindu',
    emergencyContact: '9876541012',
    employeeId: 'EMP011',
    jobTitle: 'Marketing Manager',
    departmentName: 'Marketing'
  },
  {
    fullName: 'Kavya Menon',
    email: 'kavya@techcorp.in',
    rawPassword: 'Kavya@123',
    role: 'end_user',
    department: 'Marketing',
    phone: '9876541012',
    aadhaar: '1111-2222-3012',
    dob: '27/10/1998',
    address: 'Thiruvananthapuram, Kerala',
    pan: 'ABCPK1012F',
    salary: 46000,
    bankAccount: '9001234567890012',
    upi: 'kavya@upi',
    bloodGroup: 'O+',
    religion: 'Hindu',
    emergencyContact: '9876541013',
    employeeId: 'EMP012',
    jobTitle: 'Content Writer',
    departmentName: 'Marketing'
  },
  {
    fullName: 'Raj Patel',
    email: 'raj@techcorp.in',
    rawPassword: 'Raj@123',
    role: 'end_user',
    department: 'Marketing',
    phone: '9876541013',
    aadhaar: '1111-2222-3013',
    dob: '11/08/1993',
    address: 'Ahmedabad, Gujarat',
    pan: 'ABCPR1013F',
    salary: 53000,
    bankAccount: '9001234567890013',
    upi: 'raj@upi',
    bloodGroup: 'A+',
    religion: 'Hindu',
    emergencyContact: '9876541014',
    employeeId: 'EMP013',
    jobTitle: 'Marketing Analyst',
    departmentName: 'Marketing'
  },
  {
    fullName: 'Tanvi Bhatt',
    email: 'tanvi@techcorp.in',
    rawPassword: 'Tanvi@123',
    role: 'end_user',
    department: 'Marketing',
    phone: '9876541014',
    aadhaar: '1111-2222-3014',
    dob: '16/03/1996',
    address: 'Surat, Gujarat',
    pan: 'ABCPT1014F',
    salary: 49000,
    bankAccount: '9001234567890014',
    upi: 'tanvi@upi',
    bloodGroup: 'B+',
    religion: 'Jain',
    emergencyContact: '9876541015',
    employeeId: 'EMP014',
    jobTitle: 'Brand Manager',
    departmentName: 'Marketing'
  },
  {
    fullName: 'Harsh Verma',
    email: 'harsh@techcorp.in',
    rawPassword: 'Harsh@123',
    role: 'end_user',
    department: 'Finance',
    phone: '9876541015',
    aadhaar: '1111-2222-3015',
    dob: '07/07/1994',
    address: 'Bhopal, Madhya Pradesh',
    pan: 'ABCPH1015F',
    salary: 57000,
    bankAccount: '9001234567890015',
    upi: 'harsh@upi',
    bloodGroup: 'O-',
    religion: 'Hindu',
    emergencyContact: '9876541016',
    employeeId: 'EMP015',
    jobTitle: 'Finance Executive',
    departmentName: 'Finance'
  }
];

const inventoryDefinitions = [
  {
    datasetName: 'HR Employee Records',
    ownerDepartment: 'HR',
    sourceType: 'csv',
    overallClassification: 'sensitive',
    accessControl: 'basic',
    encryptionEnabled: false,
    consentCoveragePercent: 65,
    columns: [
      { name: 'name', classification: 'pii' },
      { name: 'email', classification: 'pii' },
      { name: 'phone', classification: 'pii' },
      { name: 'aadhaar', classification: 'pii' },
      { name: 'dob', classification: 'pii' },
      { name: 'address', classification: 'pii' },
      { name: 'emergency_contact', classification: 'pii' },
      { name: 'blood_group', classification: 'sensitive' },
      { name: 'religion', classification: 'sensitive' },
      { name: 'employee_id', classification: 'non_personal' },
      { name: 'job_title', classification: 'non_personal' }
    ]
  },
  {
    datasetName: 'Finance Payment Records',
    ownerDepartment: 'Finance',
    sourceType: 'csv',
    overallClassification: 'financial',
    accessControl: 'basic',
    encryptionEnabled: false,
    consentCoveragePercent: 70,
    columns: [
      { name: 'name', classification: 'pii' },
      { name: 'salary', classification: 'financial' },
      { name: 'bank_account', classification: 'financial' },
      { name: 'pan', classification: 'pii' },
      { name: 'upi_id', classification: 'financial' }
    ]
  },
  {
    datasetName: 'Marketing Contact List',
    ownerDepartment: 'Marketing',
    sourceType: 'csv',
    overallClassification: 'pii',
    accessControl: 'none',
    encryptionEnabled: false,
    consentCoveragePercent: 45,
    columns: [
      { name: 'name', classification: 'pii' },
      { name: 'email', classification: 'pii' },
      { name: 'phone', classification: 'pii' },
      { name: 'department_name', classification: 'non_personal' }
    ]
  },
  {
    datasetName: 'Employee Directory',
    ownerDepartment: 'IT',
    sourceType: 'schema',
    overallClassification: 'non_personal',
    accessControl: 'strict',
    encryptionEnabled: true,
    consentCoveragePercent: 90,
    columns: [
      { name: 'employee_id', classification: 'non_personal' },
      { name: 'job_title', classification: 'non_personal' },
      { name: 'department_name', classification: 'non_personal' },
      { name: 'email', classification: 'pii' }
    ]
  }
];

const consentTemplates = [
  {
    purpose: 'marketing',
    displayName: 'Marketing Communications',
    description:
      'I agree to receive promotional emails, SMS and WhatsApp messages about products, offers and company news from TechCorp India',
    status: 'active',
    expiresAt: (now) => addMonths(now, 6),
    grantedAt: (now) => now
  },
  {
    purpose: 'analytics',
    displayName: 'Usage Analytics & Tracking',
    description:
      'I agree to allow TechCorp India to track how I use internal systems and portals to help improve their performance and experience',
    status: 'active',
    expiresAt: (now) => addMonths(now, 3),
    grantedAt: (now) => now
  },
  {
    purpose: 'data_sharing',
    displayName: 'Third Party Data Sharing',
    description:
      'I agree to allow TechCorp India to share my personal data with trusted third party partners such as banks, insurance providers and government agencies',
    status: 'revoked',
    expiresAt: (now) => addMonths(now, 12),
    grantedAt: (now) => addDays(now, -15)
  },
  {
    purpose: 'notifications',
    displayName: 'System Alerts & Notifications',
    description:
      'I agree to receive important system notifications such as payslip updates, leave balance alerts and account reminders from TechCorp India',
    status: 'active',
    expiresAt: (now) => addMonths(now, 1),
    grantedAt: (now) => now
  },
  {
    purpose: 'profiling',
    displayName: 'Behavioural Profiling',
    description:
      'I agree to allow TechCorp India to analyse my work patterns and behaviour to create a personalised profile for suggesting training courses and career opportunities',
    status: 'expired',
    expiresAt: (now) => addDays(now, -2),
    grantedAt: (now) => addMonths(now, -2)
  }
];

const auditActionMap = {
  login: { module: 'auth', severity: 'low' },
  consent_granted: { module: 'consent', severity: 'low' },
  consent_revoked: { module: 'consent', severity: 'medium' },
  request_submitted: { module: 'rights_request', severity: 'medium' },
  request_approved: { module: 'rights_request', severity: 'medium' },
  request_rejected: { module: 'rights_request', severity: 'high' },
  data_classified: { module: 'data_discovery', severity: 'low' },
  breach_detected: { module: 'breach_risk', severity: 'high' }
};

const auditActions = Object.keys(auditActionMap);

const seed = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI not found in .env');
  }

  await mongoose.connect(mongoUri);

  try {
    await Promise.all([
      User.deleteMany({}),
      DataInventory.deleteMany({}),
      Consent.deleteMany({}),
      RightsRequest.deleteMany({}),
      AuditLog.deleteMany({}),
      DataFlow.deleteMany({}),
      RefreshToken.deleteMany({})
    ]);

    const usersPayload = await Promise.all(
      userDefinitions.map(async (user) => ({
        ...user,
        password: await bcrypt.hash(user.rawPassword, 10)
      }))
    );

    const usersToCreate = usersPayload.map(({ rawPassword, ...user }) => user);
    const createdUsers = await User.create(usersToCreate);

    const usersByEmail = createdUsers.reduce((acc, user) => {
      acc[user.email] = user;
      return acc;
    }, {});

    await DataInventory.insertMany(inventoryDefinitions);

    const testUser = await User.findOne({ email: 'arya@techcorp.in' });
    console.log('Encryption test:');
    console.log('Aadhaar in DB:', testUser?.aadhaar);
    console.log('Masked display:', testUser?.getMaskedFields().aadhaar);

    const now = new Date();
    const endUsers = createdUsers.filter((user) => user.role === 'end_user');
    const consentRows = endUsers.flatMap((endUser) =>
      consentTemplates.map((template) => ({
        user: endUser._id,
        purpose: template.purpose,
        displayName: template.displayName,
        description: template.description,
        status: template.status,
        expiresAt: template.expiresAt(now),
        grantedAt: template.grantedAt(now)
      }))
    );
    await Consent.insertMany(consentRows);

    const rightsRequestRows = [
      {
        user: usersByEmail['arya@techcorp.in']._id,
        type: 'delete',
        status: 'pending',
        requestText: 'Please delete all my personal data from your systems',
        extractedFields: [],
        fullDeletion: true,
        aiConfidence: 95,
        aiReasoning: 'User wants complete account deletion',
        autoProcess: false,
        slaDeadline: addDays(now, 3),
        slaStatus: 'on_track'
      },
      {
        user: usersByEmail['sneha@techcorp.in']._id,
        type: 'access',
        status: 'auto_approved',
        requestText: 'I want to see all data you have on me',
        aiConfidence: 95,
        aiReasoning: 'User wants to see their data',
        autoProcess: true,
        autoProcessedAt: now,
        autoProcessingResult: 'Access request auto processed successfully',
        slaDeadline: addDays(now, 3),
        slaStatus: 'on_track'
      },
      {
        user: usersByEmail['rohan@techcorp.in']._id,
        type: 'correct',
        status: 'pending',
        requestText: 'Please correct my address in your records',
        extractedField: 'address',
        extractedCurrentValue: 'Nashik, Maharashtra',
        extractedNewValue: 'Mumbai',
        aiConfidence: 72,
        aiReasoning: 'Potential address correction but needs manual review',
        autoProcess: false,
        slaDeadline: addDays(now, 3),
        slaStatus: 'on_track'
      },
      {
        user: usersByEmail['meera@techcorp.in']._id,
        type: 'delete',
        status: 'rejected',
        requestText: 'Delete my marketing data',
        adminNote: 'Cannot delete as data is required for active employment contract',
        extractedFields: ['address'],
        aiConfidence: 80,
        aiReasoning: 'Delete request involves non-deletable employment-linked data',
        autoProcess: false,
        processedAt: now,
        slaDeadline: addDays(now, 3),
        slaStatus: 'on_track'
      },
      {
        user: usersByEmail['vikram@techcorp.in']._id,
        type: 'access',
        status: 'auto_approved',
        requestText: 'Show me what personal data you store about me',
        aiConfidence: 95,
        aiReasoning: 'User wants to see their data',
        autoProcess: true,
        autoProcessedAt: now,
        autoProcessingResult: 'Access request auto processed successfully',
        slaDeadline: addDays(now, 3),
        slaStatus: 'on_track'
      }
    ];
    await RightsRequest.insertMany(rightsRequestRows);

    const auditRows = Array.from({ length: 30 }).map((_, index) => {
      const actor = createdUsers[Math.floor(Math.random() * createdUsers.length)];
      const action = auditActions[index % auditActions.length];
      const mapping = auditActionMap[action];
      const createdAt = randomDateInPastDays(30);

      return {
        actor: actor.fullName,
        action,
        module: mapping.module,
        severity: mapping.severity,
        metadata: {
          actorEmail: actor.email,
          actorRole: actor.role,
          actorDepartment: actor.departmentName || actor.department,
          label: `${capitalizePurpose(action)} event`,
          traceId: `TC-AUD-${String(index + 1).padStart(4, '0')}`
        },
        createdAt,
        updatedAt: createdAt
      };
    });
    await AuditLog.insertMany(auditRows);

    console.log('✅ Seed Complete — TechCorp India Pvt Ltd');
    console.log('==========================================');
    console.log('👑 ADMIN:');
    console.log('   anushka@techcorp.in / Admin@123');
    console.log('');
    console.log('🔒 DATA OFFICERS:');
    console.log('   rahul@techcorp.in / Officer@123 (HR)');
    console.log('   aakan@techcorp.in / Officer@123 (Finance)');
    console.log('   arjun@techcorp.in / Officer@123 (Marketing)');
    console.log('');
    console.log('👤 END USERS (password = FirstName@123):');
    console.log('   arya@techcorp.in / Arya@123');
    console.log('   sneha@techcorp.in / Sneha@123');
    console.log('   rohan@techcorp.in / Rohan@123');
    console.log('   meera@techcorp.in / Meera@123');
    console.log('   vikram@techcorp.in / Vikram@123');
    console.log('   pooja@techcorp.in / Pooja@123');
    console.log('   karan@techcorp.in / Karan@123');
    console.log('   divya@techcorp.in / Divya@123');
    console.log('   amit@techcorp.in / Amit@123');
    console.log('   nisha@techcorp.in / Nisha@123');
    console.log('   sid@techcorp.in / Sid@123');
    console.log('   kavya@techcorp.in / Kavya@123');
    console.log('   raj@techcorp.in / Raj@123');
    console.log('   tanvi@techcorp.in / Tanvi@123');
    console.log('   harsh@techcorp.in / Harsh@123');
    console.log('==========================================');
  } finally {
    await mongoose.disconnect();
  }
};

seed().catch(async (error) => {
  console.error('❌ Seed failed:', error.message);
  await mongoose.disconnect();
  process.exit(1);
});
