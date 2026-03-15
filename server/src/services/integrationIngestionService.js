const asString = (value = '') => String(value || '').trim();

const parseDate = (value) => {
  if (!value) return new Date();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const resolveEventType = (payload = {}) =>
  asString(payload.eventType || payload.type || payload.action || payload.event || 'external_event') || 'external_event';

const resolveEventId = (payload = {}) => asString(payload.eventId || payload.id || payload.referenceId || '');

const resolveSubject = (payload = {}) => {
  const subject = payload.subject || payload.user || payload.customer || {};
  return {
    externalId: asString(subject.externalId || subject.userId || subject.id || payload.subjectId || payload.userId || ''),
    email: asString(subject.email || payload.email || ''),
    name: asString(subject.name || payload.name || '')
  };
};

export const normalizeIngestPayload = (payload = {}, mode = 'webhook') => {
  const safePayload = payload && typeof payload === 'object' ? payload : {};
  const source = safePayload.source || {};

  return {
    sourceName: asString(source.name || safePayload.sourceName || 'External Partner'),
    sourceUrl: asString(source.url || safePayload.sourceUrl || ''),
    eventType: resolveEventType(safePayload),
    eventId: resolveEventId(safePayload),
    occurredAt: parseDate(safePayload.occurredAt || safePayload.timestamp || safePayload.createdAt),
    subject: resolveSubject(safePayload),
    data: safePayload.data && typeof safePayload.data === 'object' ? safePayload.data : safePayload,
    rawPayload: safePayload,
    ingestMode: mode
  };
};

export const normalizeBatchPayload = (items = []) => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((row) => row && typeof row === 'object')
    .map((row) => normalizeIngestPayload(row, 'batch'));
};
