import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';
import { Download, Eye, FilePenLine, FileText, Trash2 } from 'lucide-react';

import api from '../../lib/api';
import { useAuth } from '../auth/AuthContext';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';
import { AdminRightsPage } from './AdminRightsPage';

const typeBadge = {
  access: 'bg-blue-500/20 text-blue-300',
  correct: 'bg-amber-500/20 text-amber-300',
  delete: 'bg-rose-500/20 text-rose-300',
  portability: 'bg-emerald-500/20 text-emerald-300'
};

const typeBorder = {
  access: 'border-l-blue-500',
  correct: 'border-l-amber-500',
  delete: 'border-l-rose-500',
  portability: 'border-l-violet-500'
};

const statusMeta = {
  pending: { icon: '🟡', label: 'Pending' },
  auto_approved: { icon: '✅', label: 'Completed' },
  approved: { icon: '✅', label: 'Approved' },
  rejected: { icon: '❌', label: 'Rejected' }
};

const typeIcon = {
  access: Eye,
  correct: FilePenLine,
  delete: Trash2,
  portability: Download
};

const toTitle = (value = '') =>
  String(value)
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (char) => char.toUpperCase())
    .trim();

const parseFileName = (contentDisposition, fallback) => {
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(contentDisposition || '');
  const rawName = decodeURIComponent(match?.[1] || match?.[2] || '');
  return rawName || fallback;
};

const downloadGenerated = async (request) => {
  const response = await api.get(`/rights/download/${request._id}`, { responseType: 'arraybuffer' });
  const contentType = response.headers?.['content-type'] || '';

  if (contentType.includes('application/json')) {
    const text = new TextDecoder().decode(response.data);
    let message = 'Unable to download file';
    try {
      const parsed = JSON.parse(text);
      message = parsed.message || message;
    } catch {
      message = text || message;
    }
    throw new Error(message);
  }

  const fallbackMime =
    request.type === 'portability'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf';

  const blob = new Blob([response.data], { type: contentType || fallbackMime });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = parseFileName(
    response.headers?.['content-disposition'],
    request.generatedFileName || `rights-file-${request._id}`
  );
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
};

const downloadLetter = (request) => {
  const blob = new Blob([request.legalLetterText || 'No legal letter available'], { type: 'text/plain;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `legal-letter-${request._id}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
};

export const RightsRequestPage = () => {
  const { user } = useAuth();
  const isAdminView = user?.role !== 'end_user';

  const [text, setText] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/rights');
      setRows(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    try {
      await api.post('/rights', { requestText: text });
      setText('');
      toast.success('Request submitted');
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to submit request');
    }
  };

  if (isAdminView) return <AdminRightsPage />;

  return (
    <div className="space-y-4">
      <Card title={<span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white"><FileText className="h-4 w-4" /></span>Submit New Request</span>}>
        <form onSubmit={submit} className="space-y-3">
          <textarea
            className="h-32 w-full rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Type your request in plain English..."
            required
          />
          <button className="rounded-lg bg-indigo-500 px-4 py-2 text-sm">Submit New Request</button>
        </form>
      </Card>

      <Card title={<span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#1d4ed8,#3b82f6)] text-white"><FileText className="h-4 w-4" /></span>My Requests</span>}>
        {loading ? (
          <LoadingState label="Loading your requests..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No requests submitted" description="Your rights requests will appear here." />
        ) : (
          <div className="space-y-3">
            {rows.map((request) => {
              const status = statusMeta[request.status] || statusMeta.pending;
              const Icon = typeIcon[request.type] || FileText;
              return (
                <div key={request._id} className={`rounded-r-xl rounded-l-md border border-ds-border border-l-[3px] p-4 ${typeBorder[request.type] || 'border-l-ds-accent'}`}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs ${typeBadge[request.type] || 'bg-slate-600 text-slate-100'}`}>
                      <Icon className="h-3.5 w-3.5" />
                      {toTitle(request.type)}
                    </span>
                    <span className="text-sm text-slate-300">{status.icon} {status.label}</span>
                  </div>

                  <p className="text-sm text-slate-200">{request.requestText}</p>
                  <p className="mt-1 text-xs text-slate-400">Submitted: {dayjs(request.createdAt).format('DD MMM YYYY hh:mm A')}</p>
                  <p className="mt-1 text-xs text-slate-400">SLA deadline: {request.slaDeadline ? dayjs(request.slaDeadline).format('DD MMM YYYY hh:mm A') : '—'}</p>
                  <p className="mt-1 text-xs text-slate-400">AI Confidence: {request.aiConfidence ?? 0}%</p>

                  <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-400">
                    <span className={`h-2 w-2 rounded-full ${request.createdAt ? 'bg-ds-accent2' : 'bg-slate-600'}`} />
                    <span>Submitted</span>
                    <span className="h-px w-8 bg-ds-border" />
                    <span className={`h-2 w-2 rounded-full ${request.status === 'pending' ? 'bg-ds-accent2' : 'bg-slate-600'}`} />
                    <span>Processing</span>
                    <span className="h-px w-8 bg-ds-border" />
                    <span className={`h-2 w-2 rounded-full ${['approved', 'auto_approved', 'rejected'].includes(request.status) ? 'bg-ds-accent2' : 'bg-slate-600'}`} />
                    <span>Completed</span>
                  </div>

                  {request.status === 'pending' ? (
                    <p className="mt-2 text-xs text-amber-200">⏱️ {request.slaDeadline ? `${dayjs(request.slaDeadline).diff(dayjs(), 'hour')} hours remaining` : 'SLA running'}</p>
                  ) : null}

                  {(request.status === 'auto_approved' || request.status === 'approved') && request.type === 'access' ? (
                    <button
                      className="mt-3 rounded bg-indigo-500 px-3 py-1 text-sm"
                      onClick={async () => {
                        try {
                          await downloadGenerated(request);
                        } catch (error) {
                          toast.error(error.message || 'Unable to download data report');
                        }
                      }}
                    >
                      📥 Download My Data Report (PDF)
                    </button>
                  ) : null}

                  {(request.status === 'auto_approved' || request.status === 'approved') && request.type === 'correct' ? (
                    <p className="mt-3 text-sm text-emerald-300">
                      ✅ Your {toTitle(request.extractedField)} has been updated to {request.extractedNewValue || 'the submitted value'}
                      <br />
                      {request.status === 'auto_approved' ? 'Auto processed' : 'Processed'}: {request.autoProcessedAt || request.processedAt ? dayjs(request.autoProcessedAt || request.processedAt).format('DD MMM YYYY') : '—'}
                    </p>
                  ) : null}

                  {(request.status === 'auto_approved' || request.status === 'approved') && request.type === 'delete' ? (
                    <div className="mt-3 text-sm text-rose-200">
                      <p>🗑️ The following data has been deleted:</p>
                      <ul className="mt-1 list-inside list-disc">
                        {(request.extractedFields || []).map((field) => (
                          <li key={field}>{toTitle(field)}</li>
                        ))}
                      </ul>
                      <p className="mt-1 text-xs text-slate-400">
                        Deleted on {request.processedAt ? dayjs(request.processedAt).format('DD MMM YYYY') : '—'}
                      </p>
                      <button className="mt-2 rounded bg-slate-700 px-3 py-1 text-xs" onClick={() => downloadLetter(request)}>
                        📥 Download Legal Letter
                      </button>
                    </div>
                  ) : null}

                  {(request.status === 'auto_approved' || request.status === 'approved') && request.type === 'portability' ? (
                    <button
                      className="mt-3 rounded bg-indigo-500 px-3 py-1 text-sm"
                      onClick={async () => {
                        try {
                          await downloadGenerated(request);
                        } catch (error) {
                          toast.error(error.message || 'Unable to download data export');
                        }
                      }}
                    >
                      📥 Download My Data Export (Excel)
                    </button>
                  ) : null}

                  {request.status === 'rejected' ? (
                    <div className="mt-3 space-y-2 text-sm">
                      <p>❌ Request rejected</p>
                      <p className="text-slate-300">Reason: {request.adminNote || 'No reason provided'}</p>
                      <button className="rounded bg-slate-700 px-3 py-1" onClick={() => downloadLetter(request)}>
                        📥 Download Rejection Letter
                      </button>
                      <button
                        className="rounded bg-slate-700 px-3 py-1"
                        onClick={() => setText(request.requestText)}
                      >
                        Submit New Request
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
