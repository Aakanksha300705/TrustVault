import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import dayjs from 'dayjs';

import User from '../models/User.js';
import Consent from '../models/Consent.js';
import RightsRequest from '../models/RightsRequest.js';
import AuditLog from '../models/AuditLog.js';
import { generateLegalLetterText } from './aiService.js';
import { createSnapshot } from './rollbackService.js';
import { decrypt, maskAadhaar, maskPan, maskBankAccount } from '../utils/encryption.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRoot = path.resolve(__dirname, '../uploads');
const reportsDir = path.join(uploadsRoot, 'reports');
const exportsDir = path.join(uploadsRoot, 'exports');
const lettersDir = path.join(uploadsRoot, 'letters');

const CORRECTABLE_FIELDS = ['phone', 'address', 'emergencyContact', 'upi', 'bloodGroup'];
const DELETABLE_FIELDS = ['phone', 'address', 'emergencyContact', 'bloodGroup', 'religion', 'upi', 'salary', 'bankAccount'];
const NON_DELETABLE_REASONS = {
  fullName: 'Required for employment contract',
  name: 'Required for employment contract',
  email: 'Required for account continuity',
  employeeId: 'Required for employment records',
  aadhaar: 'Required for compliance',
  pan: 'Required for tax filing',
  jobTitle: 'Required for employment records',
  departmentName: 'Required for employment records'
};

const ensureDir = async (dirPath) => {
  await fs.promises.mkdir(dirPath, { recursive: true });
};

const label = (value = '') =>
  String(value)
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (char) => char.toUpperCase())
    .trim();

const cleanPart = (value = '') => String(value).replace(/[^a-zA-Z0-9_-]/g, '') || 'NA';

const classifyRowColor = (classification = '') => {
  if (classification === 'PII') return 'FDEBD0';
  if (classification === 'Financial') return 'FCF3CF';
  if (classification === 'Sensitive') return 'F5B7B1';
  return 'D5F5E3';
};

const writeAudit = async ({ actor, action, severity, details, metadata = {} }) => {
  await AuditLog.create({
    actor: String(actor),
    action,
    module: 'rights_request',
    severity,
    details,
    metadata: {
      details,
      ...metadata
    }
  });
};

const getBundle = async (userId) => {
  const [user, consents, requests] = await Promise.all([
    User.findById(userId).select('-password'),
    Consent.find({ user: userId }).sort({ createdAt: -1 }),
    RightsRequest.find({ user: userId }).sort({ createdAt: -1 })
  ]);

  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  return { user, consents, requests };
};

const writeLetterFile = async (requestId, letterText) => {
  await ensureDir(lettersDir);
  const fileName = `letter_${cleanPart(requestId)}_${dayjs().format('YYYYMMDD_HHmmss')}.txt`;
  const filePath = path.join(lettersDir, fileName);
  await fs.promises.writeFile(filePath, letterText, 'utf-8');
  return { fileName, filePath, fileUrl: `/uploads/letters/${fileName}` };
};

export const processAccessRequest = async (userId, requestId) => {
  const { user, consents, requests } = await getBundle(userId);
  const request = await RightsRequest.findById(requestId);
  if (!request) throw new Error('Rights request not found');

  await ensureDir(reportsDir);
  const timestamp = dayjs().format('YYYYMMDD_HHmmss');
  const fileName = `report_${cleanPart(user.employeeId || user._id)}_${timestamp}.pdf`;
  const filePath = path.join(reportsDir, fileName);

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 42 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(14).text('TECHCORP INDIA PVT LTD');
    doc.fontSize(16).text('Personal Data Report');
    doc.text('════════════════════════════════════');
    doc.fontSize(10).text(`Generated: ${dayjs().format('DD MMM YYYY, hh:mm A')}`);
    doc.text(`Employee ID: ${user.employeeId || '—'}`);
    doc.text('DPDP Act Reference: Section 11');
    doc.moveDown(0.6);

    doc.fontSize(12).text('SECTION 1: PERSONAL INFORMATION');
    doc.fontSize(10).text(`Full Name: ${user.fullName || '—'}`);
    doc.text(`Email: ${user.email || '—'}`);
    doc.text(`Phone: ${user.phone || '—'}`);
    doc.text(`Date of Birth: ${user.dob || '—'}`);
    doc.text(`Address: ${user.address || '—'}`);
    doc.text(`Emergency Contact: ${user.emergencyContact || '—'}`);

    doc.moveDown(0.5).fontSize(12).text('SECTION 2: IDENTITY DOCUMENTS').fontSize(10);
    doc.text(`Aadhaar Number: ${maskAadhaar(decrypt(user.aadhaar))}`);
    doc.text(`PAN Number: ${maskPan(decrypt(user.pan))}`);

    doc.moveDown(0.5).fontSize(12).text('SECTION 3: EMPLOYMENT DETAILS').fontSize(10);
    doc.text(`Employee ID: ${user.employeeId || '—'}`);
    doc.text(`Job Title: ${user.jobTitle || '—'}`);
    doc.text(`Department: ${user.departmentName || user.department || '—'}`);

    doc.moveDown(0.5).fontSize(12).text('SECTION 4: FINANCIAL INFORMATION').fontSize(10);
    doc.text(`Salary: ₹${user.salary ?? '—'}`);
    doc.text(`Bank Account: ${maskBankAccount(decrypt(user.bankAccount))}`);
    doc.text(`UPI ID: ${user.upi || '—'}`);

    doc.moveDown(0.5).fontSize(12).text('SECTION 5: SENSITIVE INFORMATION').fontSize(10);
    doc.text(`Blood Group: ${user.bloodGroup || '—'}`);
    doc.text(`Religion: ${user.religion || '—'}`);

    const consentMap = new Map(consents.map((item) => [item.purpose, item]));
    const consentRows = [
      ['marketing', 'Marketing Communications'],
      ['analytics', 'Usage Analytics'],
      ['data_sharing', 'Third Party Data Sharing'],
      ['notifications', 'System Notifications'],
      ['profiling', 'Behavioural Profiling']
    ];

    doc.moveDown(0.5).fontSize(12).text('SECTION 6: CONSENT STATUS').fontSize(10);
    consentRows.forEach(([key, title]) => {
      doc.text(`${title}: ${consentMap.get(key)?.status || 'not_available'}`);
    });

    doc.moveDown(0.5).fontSize(12).text('SECTION 7: RIGHTS REQUEST HISTORY').fontSize(10);
    requests.slice(0, 20).forEach((item) => {
      doc.text(`- ${dayjs(item.createdAt).format('DD MMM YYYY')}: ${String(item.type).toUpperCase()} (${item.status})`);
    });

    doc.moveDown();
    doc.text('════════════════════════════════════');
    doc.text('This report was generated in accordance');
    doc.text('with Section 11 of the Digital Personal');
    doc.text('Data Protection Act, 2023');
    doc.text('════════════════════════════════════');

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  const letter = await generateLegalLetterText({
    outcome: 'approved',
    requestType: 'access',
    userName: user.fullName,
    requestId: String(request._id),
    isAutoProcessed: true
  });
  await writeLetterFile(request._id, letter);

  request.status = 'auto_approved';
  request.autoProcessedAt = new Date();
  request.autoProcessingResult = 'Access request auto processed successfully';
  request.generatedFileName = fileName;
  request.generatedFileUrl = `/uploads/reports/${fileName}`;
  request.legalLetterText = letter;
  request.processingNote = 'Processed automatically by TrustVault engine';
  await request.save();

  await writeAudit({
    actor: user._id,
    action: 'data_report_generated',
    severity: 'low',
    details: `Personal data report generated for ${user.fullName}`,
    metadata: { requestId: String(request._id), userId: String(user._id) }
  });

  await writeAudit({
    actor: user._id,
    action: 'request_auto_approved',
    severity: 'low',
    details: `access request auto processed for ${user.fullName}`,
    metadata: { requestId: String(request._id), userId: String(user._id) }
  });

  return { filePath, fileName, fileUrl: request.generatedFileUrl, request };
};

export const processCorrectRequest = async (userId, requestId, field, newValue, options = {}) => {
  const user = await User.findById(userId);
  const request = await RightsRequest.findById(requestId);
  if (!user) throw new Error('User not found');
  if (!request) throw new Error('Rights request not found');

  if (!CORRECTABLE_FIELDS.includes(field)) {
    const error = new Error('This field cannot be self-corrected and requires verification. Please contact HR directly.');
    error.statusCode = 400;
    throw error;
  }

  const oldValue = user[field];

  await createSnapshot({
    actionType: 'correct',
    originalRequestId: requestId,
    affectedUserId: userId,
    performedBy: options.actorId || userId,
    snapshotData: {
      field,
      oldValue,
      newValue
    },
    rollbackWindowHours: 24
  });

  user[field] = newValue;
  await user.save();

  const isAutoProcessed = Boolean(options.isAutoProcessed);
  const actorId = options.actorId || user._id;
  const adminName = options.adminName || 'Data Protection Officer';

  const letter = await generateLegalLetterText({
    outcome: 'approved',
    requestType: 'correct',
    userName: user.fullName,
    requestId: String(request._id),
    isAutoProcessed,
    adminName,
    fieldName: label(field),
    oldValue: oldValue ?? '—',
    newValue
  });
  await writeLetterFile(request._id, letter);

  request.extractedField = field;
  request.extractedCurrentValue = oldValue ?? '';
  request.extractedNewValue = newValue;
  request.legalLetterText = letter;
  request.processingNote = isAutoProcessed ? 'Auto-corrected by confidence policy' : 'Manually approved correction';

  if (isAutoProcessed) {
    request.status = 'auto_approved';
    request.autoProcessedAt = new Date();
    request.autoProcessingResult = 'Correct request auto processed successfully';
  } else {
    request.status = 'approved';
    request.processedAt = new Date();
    request.processedBy = actorId;
  }

  await request.save();

  await writeAudit({
    actor: actorId,
    action: isAutoProcessed ? 'data_corrected_auto' : 'data_corrected_manual',
    severity: 'high',
    details: isAutoProcessed
      ? `${field} auto-corrected for ${user.fullName}: ${oldValue ?? '—'} → ${newValue}`
      : `${field} manually corrected for ${user.fullName} by ${adminName}: ${oldValue ?? '—'} → ${newValue}`,
    metadata: { requestId: String(request._id), userId: String(user._id) }
  });

  if (isAutoProcessed) {
    await writeAudit({
      actor: actorId,
      action: 'request_auto_approved',
      severity: 'low',
      details: `correct request auto processed for ${user.fullName}`,
      metadata: { requestId: String(request._id), userId: String(user._id) }
    });
  }

  return { user, oldValue, newValue, request };
};

export const processDeleteRequest = async (userId, requestId, fields, fullDeletion, adminId, adminName = 'Admin') => {
  const user = await User.findById(userId);
  const request = await RightsRequest.findById(requestId);
  if (!user) throw new Error('User not found');
  if (!request) throw new Error('Rights request not found');

  let deleted = [];
  let retained = [];

  if (fullDeletion) {
    const fullDeletionTargets = [
      'phone',
      'address',
      'emergencyContact',
      'bloodGroup',
      'religion',
      'upi',
      'salary',
      'bankAccount',
      'dob'
    ];

    const deletedFieldsSnapshot = {};
    fullDeletionTargets.forEach((field) => {
      deletedFieldsSnapshot[field] = user[field];
    });

    await createSnapshot({
      actionType: 'delete',
      originalRequestId: requestId,
      affectedUserId: userId,
      performedBy: adminId,
      snapshotData: {
        deletedFields: deletedFieldsSnapshot,
        flags: {
          wasSoftDeleted: true,
          previousFullName: user.fullName
        }
      },
      rollbackWindowHours: 48
    });

    fullDeletionTargets.forEach((field) => {
      user[field] = null;
    });

    user.fullName = `Deleted User ${user.employeeId || ''}`.trim();
    user.isDeleted = true;
    user.deletedAt = new Date();
    user.isActive = false;

    await user.save();

    deleted = fullDeletionTargets;
    retained = [
      { field: 'email', reason: 'Required for account continuity' },
      { field: 'employeeId', reason: 'Required for records' },
      { field: 'jobTitle', reason: 'Required for employment records' },
      { field: 'departmentName', reason: 'Required for employment records' }
    ];
  } else {
    const requestedFields = Array.isArray(fields) ? fields : [];

    const deletedFieldsSnapshot = {};
    requestedFields.forEach((field) => {
      if (DELETABLE_FIELDS.includes(field) && user[field] !== undefined) {
        deletedFieldsSnapshot[field] = user[field];
      }
    });

    if (Object.keys(deletedFieldsSnapshot).length) {
      await createSnapshot({
        actionType: 'delete',
        originalRequestId: requestId,
        affectedUserId: userId,
        performedBy: adminId,
        snapshotData: {
          deletedFields: deletedFieldsSnapshot,
          flags: { wasSoftDeleted: false }
        },
        rollbackWindowHours: 48
      });
    }

    requestedFields.forEach((field) => {
      if (DELETABLE_FIELDS.includes(field)) {
        user[field] = null;
        deleted.push(field);
      } else {
        retained.push({
          field,
          reason: NON_DELETABLE_REASONS[field] || 'Required for legal and employment compliance'
        });
      }
    });
    await user.save();
  }

  const letter = await generateLegalLetterText({
    outcome: 'approved',
    requestType: 'delete',
    userName: user.fullName,
    adminName,
    requestId: String(request._id),
    deletedFields: deleted.map((item) => label(item)),
    retainedFields: retained
  });
  await writeLetterFile(request._id, letter);

  request.status = 'approved';
  request.processedAt = new Date();
  request.processedBy = adminId;
  request.fullDeletion = fullDeletion;
  request.extractedFields = deleted;
  request.processingNote = fullDeletion ? 'Full deletion processed manually' : 'Selected fields deleted manually';
  request.legalLetterText = letter;
  await request.save();

  await writeAudit({
    actor: adminId,
    action: 'data_deleted',
    severity: 'high',
    details: `Fields deleted for ${user.fullName} by ${adminName}: ${deleted.join(', ')}`,
    metadata: { requestId: String(request._id), userId: String(user._id), retained }
  });

  return {
    deleted,
    retained,
    request,
    user
  };
};

export const processPortabilityRequest = async (userId, requestId) => {
  const { user, consents, requests } = await getBundle(userId);
  const request = await RightsRequest.findById(requestId);
  if (!request) throw new Error('Rights request not found');

  await ensureDir(exportsDir);
  const timestamp = dayjs().format('YYYYMMDD_HHmmss');
  const fileName = `export_${cleanPart(user.employeeId || user._id)}_${timestamp}.xlsx`;
  const filePath = path.join(exportsDir, fileName);

  const workbook = new ExcelJS.Workbook();
  const personalSheet = workbook.addWorksheet('Personal Information');
  const consentSheet = workbook.addWorksheet('Consent History');
  const requestSheet = workbook.addWorksheet('Request History');

  personalSheet.columns = [
    { header: 'Field', key: 'field', width: 28 },
    { header: 'Value', key: 'value', width: 42 },
    { header: 'Classification', key: 'classification', width: 18 }
  ];

  const personalRows = [
    ['Full Name', user.fullName, 'PII'],
    ['Email', user.email, 'PII'],
    ['Phone', user.phone, 'PII'],
    ['Aadhaar', maskAadhaar(decrypt(user.aadhaar)), 'PII'],
    ['Date of Birth', user.dob, 'PII'],
    ['Address', user.address, 'PII'],
    ['Emergency Contact', user.emergencyContact, 'PII'],
    ['PAN Number', maskPan(decrypt(user.pan)), 'PII'],
    ['Salary', user.salary, 'Financial'],
    ['Bank Account', maskBankAccount(decrypt(user.bankAccount)), 'Financial'],
    ['UPI ID', user.upi, 'Financial'],
    ['Blood Group', user.bloodGroup, 'Sensitive'],
    ['Religion', user.religion, 'Sensitive'],
    ['Employee ID', user.employeeId, 'Non Personal'],
    ['Job Title', user.jobTitle, 'Non Personal'],
    ['Department', user.departmentName || user.department, 'Non Personal']
  ];

  personalRows.forEach(([field, value, classification]) => {
    const row = personalSheet.addRow({ field, value: value ?? '—', classification });
    const color = classifyRowColor(classification);
    row.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
    });
  });

  consentSheet.columns = [
    { header: 'Purpose', key: 'purpose', width: 20 },
    { header: 'Display Name', key: 'displayName', width: 34 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Granted Date', key: 'grantedAt', width: 18 },
    { header: 'Expiry Date', key: 'expiresAt', width: 18 }
  ];

  consents.forEach((consent) => {
    consentSheet.addRow({
      purpose: consent.purpose,
      displayName: consent.displayName || label(consent.purpose),
      status: consent.status,
      grantedAt: consent.grantedAt ? dayjs(consent.grantedAt).format('DD MMM YYYY') : '—',
      expiresAt: consent.expiresAt ? dayjs(consent.expiresAt).format('DD MMM YYYY') : '—'
    });
  });

  requestSheet.columns = [
    { header: 'Date', key: 'date', width: 18 },
    { header: 'Type', key: 'type', width: 16 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Request Text', key: 'requestText', width: 56 },
    { header: 'Result', key: 'result', width: 36 }
  ];

  requests.forEach((item) => {
    requestSheet.addRow({
      date: dayjs(item.createdAt).format('DD MMM YYYY'),
      type: item.type,
      status: item.status,
      requestText: item.requestText,
      result: item.processingNote || item.autoProcessingResult || item.adminNote || '—'
    });
  });

  const styleHeaders = (sheet) => {
    const header = sheet.getRow(1);
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1F4E78' } };
    });
  };

  [personalSheet, consentSheet, requestSheet].forEach(styleHeaders);
  [personalSheet, consentSheet, requestSheet].forEach((sheet) => {
  sheet.columns.forEach((column) => {
    try {
      let maxLength = String(column.header || '').length;
      sheet.eachRow((row) => {
        const cell = row.getCell(column.key);
        const cellValue = cell.value ? String(cell.value) : '';
        if (cellValue.length > maxLength) {
          maxLength = cellValue.length;
        }
      });
      column.width = Math.min(Math.max(maxLength + 3, 14), 60);
    } catch {
      column.width = 20;
    }
  });
});

  console.log('Personal rows count:', personalRows.length);
  console.log('Consent rows count:', consents.length);
  console.log('Request rows count:', requests.length);
  console.log('User data:', {
    fullName: user.fullName,
    email: user.email,
    employeeId: user.employeeId
  });

  try {
    await workbook.xlsx.writeFile(filePath);

    const stats = fs.statSync(filePath);
    console.log(`Excel file written: ${fileName}, size: ${stats.size} bytes`);

    if (stats.size < 100) {
      throw new Error('Excel file appears empty after writing');
    }
  } catch (writeError) {
    console.error('Excel write error:', writeError);
    throw new Error(`Failed to generate Excel file: ${writeError.message}`);
  }

  const letter = await generateLegalLetterText({
    outcome: 'approved',
    requestType: 'portability',
    userName: user.fullName,
    requestId: String(request._id),
    isAutoProcessed: true
  });
  await writeLetterFile(request._id, letter);

  request.status = 'auto_approved';
  request.autoProcessedAt = new Date();
  request.autoProcessingResult = 'Portability request auto processed successfully';
  request.generatedFileName = fileName;
  request.generatedFileUrl = `/uploads/exports/${fileName}`;
  request.legalLetterText = letter;
  request.processingNote = 'Processed automatically by TrustVault engine';
  await request.save();

  await writeAudit({
    actor: user._id,
    action: 'data_exported',
    severity: 'low',
    details: `Data export generated for ${user.fullName}`,
    metadata: { requestId: String(request._id), userId: String(user._id) }
  });

  await writeAudit({
    actor: user._id,
    action: 'request_auto_approved',
    severity: 'low',
    details: `portability request auto processed for ${user.fullName}`,
    metadata: { requestId: String(request._id), userId: String(user._id) }
  });

  return { filePath, fileName, fileUrl: request.generatedFileUrl, request };
};
