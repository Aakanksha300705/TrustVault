import OpenAI from 'openai';
import { env } from '../config/env.js';

const client = env.featherlessApiKey
  ? new OpenAI({
      apiKey: env.featherlessApiKey,
      baseURL: 'https://api.featherless.ai/v1'
    })
  : null;

const fallbackClassifier = (name) => {
  const key = name.toLowerCase();
  if (/(aadhaar|pan|email|phone|name|dob|address)/.test(key)) return 'pii';
  if (/(salary|income|bank|account|ifsc|upi|card|loan)/.test(key)) return 'financial';
  if (/(health|medical|biometric|religion|caste|genetic)/.test(key)) return 'sensitive';
  return 'non_personal';
};

const CORRECTABLE_FIELDS = ['phone', 'address', 'emergencyContact', 'upi', 'bloodGroup'];
const DELETABLE_FIELDS = ['phone', 'address', 'emergencyContact', 'bloodGroup', 'religion', 'upi', 'salary', 'bankAccount'];

const clampConfidence = (value, fallback = 80) => {
  const parsed = Number(value);
  if (Number.isNaN(parsed)) return fallback;
  if (parsed < 0) return 0;
  if (parsed > 100) return 100;
  return Math.round(parsed);
};

const normalizeFieldName = (raw = '') => {
  const key = String(raw).toLowerCase().replace(/[^a-z_ ]/g, '').trim();
  const map = {
    'phone': 'phone',
    'mobile': 'phone',
    'contact number': 'phone',
    'address': 'address',
    'emergency contact': 'emergencyContact',
    'job title': 'jobTitle',
    'designation': 'jobTitle',
    'upi': 'upi',
    'upi id': 'upi',
    'blood group': 'bloodGroup',
    'religion': 'religion',
    'salary': 'salary',
    'bank account': 'bankAccount'
  };

  if (map[key]) return map[key];
  const found = Object.entries(map).find(([label]) => key.includes(label));
  return found ? found[1] : '';
};

const fallbackRightsExtraction = (requestText = '') => {
  const text = String(requestText || '').trim();
  const lower = text.toLowerCase();

  if (/(correct|rectify|update|change|wrong)/.test(lower)) {
    const candidateField = CORRECTABLE_FIELDS.find((field) => lower.includes(field.toLowerCase()));
    const sentence = text.match(/(?:should be|to|as)\s+([^.,\n]+)/i);
    const confidence = candidateField ? 88 : 72;
    return {
      type: 'correct',
      confidence,
      autoProcess: confidence > 85,
      field: candidateField || 'address',
      currentValue: '',
      newValue: sentence?.[1]?.trim() || '',
      reasoning: 'User wants to update their information'
    };
  }

  if (/(delete|erase|remove)/.test(lower)) {
    if (/(delete|erase|remove)\s+(all|everything|entire|complete)/.test(lower) || /all my data/.test(lower)) {
      return {
        type: 'delete',
        confidence: 95,
        autoProcess: false,
        fields: 'all',
        fullDeletion: true,
        reasoning: 'User wants complete account deletion'
      };
    }

    const fields = DELETABLE_FIELDS.filter((field) => {
      const readable = field.replace(/([A-Z])/g, ' $1').toLowerCase();
      return lower.includes(field.toLowerCase()) || lower.includes(readable);
    });

    return {
      type: 'delete',
      confidence: fields.length ? 90 : 78,
      autoProcess: false,
      fields: fields.length ? fields : ['address'],
      fullDeletion: false,
      reasoning: 'User wants to delete selected personal fields'
    };
  }

  if (/(port|transfer|download|export)/.test(lower)) {
    const format = /excel|xlsx/.test(lower)
      ? 'excel'
      : /csv/.test(lower)
        ? 'csv'
        : /pdf/.test(lower)
          ? 'pdf'
          : 'excel';

    return {
      type: 'portability',
      confidence: 95,
      autoProcess: true,
      format,
      reasoning: 'User wants to export their data'
    };
  }

  return {
    type: 'access',
    confidence: 95,
    autoProcess: true,
    scope: 'all',
    reasoning: 'User wants to see their data'
  };
};

const normalizeRightsExtraction = (payload = {}, requestText = '') => {
  const fallback = fallbackRightsExtraction(requestText);
  const type = ['access', 'correct', 'delete', 'portability'].includes(payload.type) ? payload.type : fallback.type;
  const confidence = clampConfidence(payload.confidence, fallback.confidence);
  const reasoning = String(payload.reasoning || fallback.reasoning || '').trim();

  if (type === 'correct') {
    const field = normalizeFieldName(payload.field) || fallback.field;
    const autoProcess = confidence > 85;
    return {
      type,
      confidence,
      autoProcess,
      field,
      currentValue: String(payload.currentValue || ''),
      newValue: String(payload.newValue || fallback.newValue || '').trim(),
      reasoning
    };
  }

  if (type === 'delete') {
    const fullDeletion = Boolean(payload.fullDeletion);
    if (fullDeletion) {
      return {
        type,
        confidence,
        autoProcess: false,
        fields: 'all',
        fullDeletion: true,
        reasoning
      };
    }

    const inputFields = Array.isArray(payload.fields) ? payload.fields : [];
    const normalized = inputFields
      .map((item) => normalizeFieldName(item))
      .filter(Boolean);

    return {
      type,
      confidence,
      autoProcess: false,
      fields: normalized.length ? normalized : fallback.fields,
      fullDeletion: false,
      reasoning
    };
  }

  if (type === 'portability') {
    const format = ['excel', 'pdf'].includes(String(payload.format).toLowerCase())
      ? String(payload.format).toLowerCase()
      : 'excel';

    return {
      type,
      confidence,
      autoProcess: true,
      format,
      reasoning
    };
  }

  return {
    type: 'access',
    confidence,
    autoProcess: true,
    scope: 'all',
    reasoning
  };
};

export const classifyColumns = async (columns = []) => {
  if (!client) {
    return columns.map((column) => ({ ...column, classification: fallbackClassifier(column.name || '') }));
  }

  const prompt = `Classify each column into one of: pii, sensitive, financial, non_personal.\nReturn strict JSON array with {name,classification}.\nColumns:${JSON.stringify(columns)}`;

  const response = await client.chat.completions.create({
    model: 'mistralai/Mistral-7B-Instruct-v0.3',
    max_tokens: 700,
    messages: [{ role: 'user', content: prompt }]
  });

  const text = response.choices[0]?.message?.content || '[]';
  try {
    const parsed = JSON.parse(text);
    return columns.map((column) => {
      const found = parsed.find((item) => item.name === column.name);
      return { ...column, classification: found?.classification || fallbackClassifier(column.name || '') };
    });
  } catch {
    return columns.map((column) => ({ ...column, classification: fallbackClassifier(column.name || '') }));
  }
};

export const classifyRightsRequest = async (requestText) => {
  if (!client) {
    return fallbackRightsExtraction(requestText);
  }

  const prompt = `Analyze this rights request and return ONLY 
a JSON object with these fields:
- type: one of access/correct/delete/portability
- confidence: number 0-100
- autoProcess: boolean
- field: (for correct only) which field to update
- newValue: (for correct only) what to update it to
- fields: (for delete only) array of field names
- fullDeletion: (for delete only) boolean
- format: (for portability only) excel or pdf
- reasoning: brief explanation

Request text: ${requestText}

Available user fields that can be corrected:
phone, address, emergencyContact, upi, bloodGroup

Available user fields that can be deleted:
phone, address, emergencyContact, bloodGroup,
religion, upi, salary, bankAccount

Fields that CANNOT be deleted:
name, email, employeeId, aadhaar, pan, jobTitle

Return ONLY valid JSON, no other text.`;

  const response = await client.chat.completions.create({
    model: 'mistralai/Mistral-7B-Instruct-v0.3',
    max_tokens: 320,
    messages: [{ role: 'user', content: prompt }]
  });

  const text = response.choices[0]?.message?.content || '{}';
  try {
    const parsed = JSON.parse(text);
    return normalizeRightsExtraction(parsed, requestText);
  } catch {
    return fallbackRightsExtraction(requestText);
  }
};

export const generateLegalLetterText = async ({
  outcome = 'approved',
  requestType,
  userName,
  adminName = 'Data Protection Officer',
  requestId = '',
  isAutoProcessed = false,
  date,
  time,
  submittedDateText,
  adminNote = '',
  fieldName = '',
  oldValue = '',
  newValue = '',
  deletedFields = [],
  retainedFields = []
}) => {
  const now = new Date();
  const humanDate = date || now.toLocaleDateString('en-IN');
  const humanTime = time || now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const refLine = `Reference Number: ${requestId || 'N/A'}`;

  if (outcome === 'rejected') {
    return `Dear ${userName},

Your ${requestType} request (Reference: ${requestId || 'N/A'}) 
submitted on ${submittedDateText || humanDate} has been reviewed and 
cannot be processed at this time.

Reason: ${adminNote}

Your rights under the Digital Personal Data 
Protection Act, 2023 remain intact. You may:
1. Submit a revised request with more details
2. Contact our Data Protection Officer
3. Raise a grievance through the TrustVault 
   grievance portal

Regards,
${adminName}
Data Protection Officer
TechCorp India Pvt Ltd`;
  }

  if (requestType === 'access') {
    return `Dear ${userName},

Your request to access your personal data 
has been automatically processed.

Your complete Personal Data Report is now 
available for download in your TrustVault 
account. This report contains all personal 
information processed by TechCorp India 
Pvt Ltd as of ${humanDate} at ${humanTime}.

This report has been generated automatically 
in accordance with Section 11 of the Digital 
Personal Data Protection Act, 2023.

${refLine}

Regards,
TrustVault Automated Compliance System
TechCorp India Pvt Ltd`;
  }

  if (requestType === 'correct' && isAutoProcessed) {
    return `Dear ${userName},

Your request to correct your personal data 
has been automatically processed.

The following update has been made:
Field: ${fieldName}
Previous Value: ${oldValue}
Updated Value: ${newValue}
Updated On: ${humanDate} at ${humanTime}

This correction has been made in accordance 
with Section 12 of the Digital Personal Data 
Protection Act, 2023.

${refLine}

Regards,
TrustVault Automated Compliance System
TechCorp India Pvt Ltd`;
  }

  if (requestType === 'correct') {
    return `Dear ${userName},

Your request to correct your personal data 
has been reviewed and approved by our 
Data Protection Officer.

The following update has been made:
Field: ${fieldName}
Previous Value: ${oldValue}
Updated Value: ${newValue}
Updated On: ${humanDate} at ${humanTime}
Approved By: ${adminName}

${refLine}

Regards,
${adminName}
Data Protection Officer
TechCorp India Pvt Ltd`;
  }

  if (requestType === 'delete') {
    const deletedText = deletedFields.length ? deletedFields.map((item) => `- ${item}`).join('\n') : '- No fields deleted';
    const retainedText = retainedFields.length
      ? retainedFields.map((item) => `- ${item.field}: ${item.reason}`).join('\n')
      : '- Aadhaar: Required for compliance\n- PAN: Required for tax filing';

    return `Dear ${userName},

Your request to delete your personal data 
has been reviewed and approved by our 
Data Protection Officer.

The following data has been permanently 
deleted from our systems:
${deletedText}

Deletion completed: ${humanDate} at ${humanTime}
Approved By: ${adminName}

The following data has been retained as 
required by law or employment contract:
${retainedText}

This deletion has been carried out in 
accordance with Section 13 of the Digital 
Personal Data Protection Act, 2023.

${refLine}

Regards,
${adminName}
Data Protection Officer
TechCorp India Pvt Ltd`;
  }

  return `Dear ${userName},

Your request to export your personal data 
has been automatically processed.

Your complete data export is now available 
for download in Excel format from your 
TrustVault account.

This export contains all personal information 
processed by TechCorp India Pvt Ltd as of 
${humanDate} at ${humanTime}.

This export has been generated in accordance 
with Section 14 of the Digital Personal Data 
Protection Act, 2023.

${refLine}

Regards,
TrustVault Automated Compliance System
TechCorp India Pvt Ltd`;
};

const normalize = (value = '') => String(value || '').toLowerCase().trim();

const includesAny = (text = '', words = []) => words.some((word) => text.includes(word));

const includesAll = (text = '', words = []) => words.every((word) => text.includes(word));

const hasAccessIntent = (text = '') => {
  const normalizedText = normalize(text);
  const hasViewVerb = includesAny(normalizedText, ['see', 'view', 'show', 'access', 'check']);
  const hasRecordNoun = includesAny(normalizedText, ['record', 'records', 'my data', 'data', 'information', 'details']);
  return hasViewVerb && hasRecordNoun;
};

const isScopedAnswer = (answer = '') => {
  const lower = normalize(answer);
  if (!lower) return false;

  const disallowedPhrases = ['my records section', 'privacy center', 'account settings privacy', 'gdpr portal'];
  if (includesAny(lower, disallowedPhrases)) return false;
  if (includesAll(lower, ['my records'])) return false;

  return true;
};

const fallbackChatReply = (message = '', userName = 'User') => {
  const text = String(message || '').toLowerCase();

  if (hasAccessIntent(text) || /(access my records|access records|show my data|right to access|dsar)/.test(text)) {
    return `To access your data in TrustVault:\n1) Open My Requests\n2) Create an Access request\n3) Track status in My Requests\n4) Download your report once processed.`;
  }

  if (/(data flow|where.*data|stored|system)/.test(text)) {
    return `Hi ${userName}, your data flow details are available under Data Flow Map. You can see which systems process your records and the protection status for each field.`;
  }

  if (/(rights|request|consent|delete|correct|portability|access)/.test(text)) {
    return `You can manage privacy requests from My Requests. You can submit access, correction, deletion, and portability requests, and track current request status there.`;
  }

  if (/(breach|risk|security|encrypted|encryption)/.test(text)) {
    return 'Your Security Status card shows current protection state. If you see a warning, open View Details and submit a concern request so your DPO can investigate quickly.';
  }

  return `Hi ${userName}, I can help with your privacy dashboard, requests, consents, and security status. Ask me things like “How do I raise a request?” or “Where is my data used?”.`;
};

const deterministicTrustVaultReply = (message = '', userName = 'User') => {
  const text = normalize(message);

  if (!text) {
    return null;
  }

  if (includesAny(text, ['dpia', 'gdpr', 'hipaa', 'ccpa'])) {
    return `Hi ${userName}, this assistant is scoped to TrustVault DPDP workflows only. In this app, use My Requests for rights requests, My Consents for consent control, Data Flow Map to view data usage, and Dashboard Security Status for risk/breach guidance.`;
  }

  if (includesAny(text, ['dpdp', 'dpdp act', 'digital personal data protection'])) {
    return `In TrustVault, DPDP is implemented through concrete user rights workflows:\n1) Access/Portability/Correction/Deletion via My Requests\n2) Consent grant/revoke via My Consents\n3) Personal data visibility via Data Flow Map\n4) Security alerts + concern submission via Dashboard > My Security Status\nUse these modules for actionable DPDP compliance in this platform.`;
  }

  if (
    includesAny(text, ['access my records', 'access records', 'show my data', 'dsar', 'right to access']) ||
    hasAccessIntent(text)
  ) {
    return `To access your data in TrustVault:\n1) Open My Requests\n2) Submit a request with type Access (or write: "I want to access my records")\n3) Track status in My Requests\n4) Download generated report when approved/auto-approved.`;
  }

  if (includesAny(text, ['correct', 'rectify', 'update my', 'wrong data'])) {
    return `To correct data in TrustVault:\n1) Open My Requests\n2) Submit a correction request with field + new value\n3) Track review/approval status\n4) Confirm update in My Profile or request history after completion.`;
  }

  if (includesAny(text, ['delete my data', 'erase', 'remove my data', 'right to erasure'])) {
    return `To request deletion in TrustVault:\n1) Open My Requests\n2) Submit a delete request (specific fields or full deletion)\n3) Compliance team reviews restricted fields and policy constraints\n4) Track final decision and letter/output in request history.`;
  }

  if (includesAny(text, ['portability', 'export', 'download data', 'transfer data'])) {
    return `For data portability in TrustVault:\n1) Open My Requests\n2) Submit portability/export request\n3) Wait for auto/manual completion\n4) Download your generated export file from the same request row.`;
  }

  if (includesAny(text, ['consent', 'grant consent', 'revoke consent'])) {
    return `Use My Consents to manage permission purpose-wise. You can grant/revoke consent, see expiry, and monitor status (active/revoked/expired). This directly controls how your data is processed in TrustVault.`;
  }

  if (includesAny(text, ['data flow', 'where my data', 'which system', 'stored where'])) {
    return `Open Data Flow Map to see where your data is stored/processed, by system. Click nodes to view field-level details, protection state, consent context, and risk indicators relevant to your profile.`;
  }

  if (includesAny(text, ['breach', 'security status', 'risk notice', 'not encrypted', 'encrypted'])) {
    return `Use Dashboard > My Security Status:\n- View Details to inspect affected systems/fields\n- Submit Rights Request/Concern from the same panel\n- Track follow-up in My Requests.\nThis is the fastest in-app path for breach or risk escalation.`;
  }

  if (includesAny(text, ['grievance', 'complaint', 'dpo', 'officer'])) {
    return `For escalation in TrustVault, submit a concern from My Security Status or create a rights request in My Requests with clear issue details. Then track processing updates and response documents in request history.`;
  }

  return null;
};

export const getUserChatbotReply = async ({ userName = 'User', role = 'end_user', message = '' }) => {
  if (role !== 'end_user') {
    return 'This assistant is available only for end users.';
  }

  const prompt = String(message || '').trim();
  if (!prompt) {
    return fallbackChatReply('', userName);
  }

  const deterministicReply = deterministicTrustVaultReply(prompt, userName);
  if (deterministicReply) {
    return deterministicReply;
  }

  if (!client) {
    return fallbackChatReply(prompt, userName);
  }

  try {
    const appContext = `TrustVault end-user modules and exact usage:
- Dashboard > My Security Status: view risk/breach details and submit concern
- My Requests: submit and track access, correct, delete, portability requests
- My Consents: grant/revoke consent and monitor expiry/status
- Data Flow Map: see systems where user data is processed/stored
- My Profile: verify personal details and updates

DPDP relevance inside this app:
- Rights execution is handled through My Requests
- Consent management is handled through My Consents
- Security/breach handling is surfaced in Dashboard security panel`;

    const response = await client.chat.completions.create({
      model: 'mistralai/Mistral-7B-Instruct-v0.3',
      max_tokens: 240,
      temperature: 0.1,
      messages: [
        {
          role: 'system',
          content:
            'You are TrustVault privacy assistant for end users only. Answer only using TrustVault features and workflows. Do not provide generic legal essays. Always map answer to exact in-app path and next steps. Keep response concise (max 6 lines). Do not mention modules not present in context.'
        },
        { role: 'system', content: appContext },
        { role: 'user', content: `User: ${userName}\nQuestion: ${prompt}` }
      ]
    });

    const answer = response.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      return fallbackChatReply(prompt, userName);
    }

    if (!isScopedAnswer(answer)) {
      return deterministicTrustVaultReply(prompt, userName) || fallbackChatReply(prompt, userName);
    }

    return answer;
  } catch {
    return fallbackChatReply(prompt, userName);
  }
};