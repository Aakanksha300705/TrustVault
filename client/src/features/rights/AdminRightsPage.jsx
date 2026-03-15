import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import duration from 'dayjs/plugin/duration';
import { toast } from 'react-toastify';

import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';

dayjs.extend(duration);

const typeBadge = {
  access: 'bg-blue-500/20 text-blue-300',
  correct: 'bg-amber-500/20 text-amber-300',
  delete: 'bg-rose-500/20 text-rose-300',
  portability: 'bg-emerald-500/20 text-emerald-300'
};

const statusBadge = {
  pending: 'bg-yellow-500/20 text-yellow-300',
  auto_approved: 'bg-emerald-500/20 text-emerald-300',
  approved: 'bg-emerald-500/20 text-emerald-300',
  rejected: 'bg-rose-500/20 text-rose-300',
  processing: 'bg-indigo-500/20 text-indigo-300',
  rolled_back: 'bg-violet-500/20 text-violet-300'
};

const NON_DELETABLE = [
  { field: 'aadhaar', reason: 'Required for compliance' },
  { field: 'pan', reason: 'Required for tax filing' }
];

const DELETABLE = ['phone', 'address', 'emergencyContact', 'bloodGroup', 'religion', 'upi', 'salary', 'bankAccount'];

const title = (value = '') =>
  String(value)
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (char) => char.toUpperCase())
    .trim();

const renderSla = (deadline) => {
  if (!deadline) return '—';
  const now = dayjs();
  const due = dayjs(deadline);
  const diffHours = due.diff(now, 'hour', true);
  if (diffHours < 0) return 'Overdue';
  return `${Math.floor(diffHours)} hours remaining`;
};

export const AdminRightsPage = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('review');
  const [selected, setSelected] = useState(null);
  const [adminNote, setAdminNote] = useState('');
  const [correctForm, setCorrectForm] = useState({ field: 'address', newValue: '' });
  const [deleteSelection, setDeleteSelection] = useState([]);
  const [rollbackMap, setRollbackMap] = useState({});
  const [rollbackTarget, setRollbackTarget] = useState(null);
  const [rollbackReason, setRollbackReason] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [{ data }, rollbackRes] = await Promise.all([
        api.get('/rights'),
        api.get('/rollback').catch(() => ({ data: [] }))
      ]);

      setRows(data);

      const mapped = {};
      rollbackRes.data.forEach((item) => {
        if (item.originalRequestId) {
          mapped[item.originalRequestId] = item;
        }
      });
      setRollbackMap(mapped);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const needsReviewRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.status === 'pending' &&
          (row.type === 'delete' || (row.type === 'correct' && Number(row.aiConfidence || 0) < 85))
      ),
    [rows]
  );

  const autoProcessedRows = useMemo(
    () => rows.filter((row) => row.status === 'auto_approved').sort((a, b) => new Date(b.autoProcessedAt) - new Date(a.autoProcessedAt)),
    [rows]
  );

  const completedRows = useMemo(
    () =>
      rows
        .filter((row) => row.status === 'approved' && (row.type === 'correct' || row.type === 'delete'))
        .sort((a, b) => new Date(b.processedAt || b.updatedAt) - new Date(a.processedAt || a.updatedAt)),
    [rows]
  );

  const getRollbackState = (row) => {
    const snapshot = rollbackMap[row._id];
    if (!snapshot) return { snapshot: null, text: 'Rollback not available', available: false };
    const hours = dayjs(snapshot.expiresAt).diff(dayjs(), 'hour', true);
    if (snapshot.status !== 'available' || hours <= 0) {
      return { snapshot, text: 'Rollback window expired', available: false };
    }
    return { snapshot, text: `Rollback available: ${Math.floor(hours)}hrs remaining`, available: true };
  };

  const openModal = (row) => {
    setSelected(row);
    setAdminNote('');
    setCorrectForm({ field: row.extractedField || 'address', newValue: row.extractedNewValue || '' });
    setDeleteSelection(row.fullDeletion ? [] : row.extractedFields || []);
  };

  const closeModal = () => {
    setSelected(null);
    setAdminNote('');
    setDeleteSelection([]);
  };

  const approve = async () => {
    if (!selected) return;
    try {
      const payload = { adminNote };
      if (selected.type === 'correct') {
        payload.field = correctForm.field;
        payload.newValue = correctForm.newValue;
      }
      if (selected.type === 'delete') {
        payload.fullDeletion = Boolean(selected.fullDeletion);
        payload.fields = selected.fullDeletion ? [] : deleteSelection;
      }

      const { data } = await api.post(`/rights/${selected._id}/approve`, payload);
      setRows((prev) => prev.map((row) => (row._id === data._id ? data : row)));
      toast.success(selected.type === 'correct' ? 'Correction completed' : 'Deletion completed');
      closeModal();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to approve request');
    }
  };

  const reject = async () => {
    if (!selected) return;
    try {
      const { data } = await api.post(`/rights/${selected._id}/reject`, { adminNote });
      setRows((prev) => prev.map((row) => (row._id === data._id ? data : row)));
      toast.info('Request rejected');
      closeModal();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to reject request');
    }
  };

  const performRollback = async () => {
    if (!rollbackTarget?.snapshot?._id) return;
    if (!rollbackReason.trim()) {
      toast.error('Rollback reason is required');
      return;
    }

    try {
      const { data } = await api.post(`/rollback/${rollbackTarget.snapshot._id}`, { rollbackReason: rollbackReason.trim() });
      toast.success(`✅ Rollback successful! ${data.message}`);
      setRollbackTarget(null);
      setRollbackReason('');
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Rollback failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          className={`rounded-lg px-4 py-2 text-sm ${activeTab === 'review' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
          onClick={() => setActiveTab('review')}
        >
          Needs Review
        </button>
        <button
          className={`rounded-lg px-4 py-2 text-sm ${activeTab === 'auto' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
          onClick={() => setActiveTab('auto')}
        >
          Auto Processed
        </button>
        <button
          className={`rounded-lg px-4 py-2 text-sm ${activeTab === 'completed' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
          onClick={() => setActiveTab('completed')}
        >
          Completed
        </button>
      </div>

      {activeTab === 'review' ? (
        <Card title="Needs Review">
          {loading ? (
            <LoadingState label="Loading review queue..." />
          ) : needsReviewRows.length === 0 ? (
            <EmptyState title="No manual review requests" description="Delete and low-confidence correct requests will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-slate-400">
                  <tr>
                    <th className="p-2">User + Department</th>
                    <th className="p-2">Type</th>
                    <th className="p-2">Request Text</th>
                    <th className="p-2">AI Suggestion</th>
                    <th className="p-2">AI Confidence %</th>
                    <th className="p-2">SLA Timer</th>
                    <th className="p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {needsReviewRows.map((row) => (
                    <tr key={row._id} className="border-t border-ds-border">
                      <td className="p-2">
                        <div className="font-medium">{row.user?.fullName}</div>
                        <div className="text-xs text-slate-400">{row.user?.departmentName || row.user?.department || '—'}</div>
                      </td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-1 text-xs ${typeBadge[row.type] || 'bg-slate-700 text-slate-100'}`}>
                          {title(row.type)}
                        </span>
                      </td>
                      <td className="max-w-xs truncate p-2" title={row.requestText}>{row.requestText}</td>
                      <td className="p-2 text-xs text-slate-300">
                        {row.type === 'correct'
                          ? `${row.extractedField || 'field'} → ${row.extractedNewValue || 'value'}`
                          : row.fullDeletion
                            ? 'Delete all personal data'
                            : (row.extractedFields || []).join(', ')}
                      </td>
                      <td className="p-2">{row.aiConfidence ?? 0}%</td>
                      <td className="p-2">{renderSla(row.slaDeadline)}</td>
                      <td className="p-2">
                        <button className="rounded bg-indigo-500 px-3 py-1 text-xs" onClick={() => openModal(row)}>
                          {row.type === 'delete' ? 'Review & Delete' : 'Review & Correct'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : activeTab === 'auto' ? (
        <Card title="Auto Processed">
          {loading ? (
            <LoadingState label="Loading auto processed requests..." />
          ) : autoProcessedRows.length === 0 ? (
            <EmptyState title="No auto processed requests" description="Auto-approved access/portability/correct requests appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-slate-400">
                  <tr>
                    <th className="p-2">User</th>
                    <th className="p-2">Type</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Processed At</th>
                    <th className="p-2">Action Taken</th>
                    <th className="p-2">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {autoProcessedRows.map((row) => (
                    <tr key={row._id} className="border-t border-ds-border">
                      <td className="p-2">{row.user?.fullName}</td>
                      <td className="p-2">{title(row.type)}</td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-1 text-xs ${statusBadge[row.status] || 'bg-slate-700 text-slate-100'}`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="p-2">{row.autoProcessedAt ? dayjs(row.autoProcessedAt).format('DD MMM YYYY, hh:mm A') : '—'}</td>
                      <td className="p-2">{row.autoProcessingResult || row.processingNote || 'Auto action completed'}</td>
                      <td className="p-2">
                        <button className="rounded bg-slate-700 px-3 py-1 text-xs" onClick={() => openModal(row)}>View Details</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card title="Completed Requests">
          {loading ? (
            <LoadingState label="Loading completed requests..." />
          ) : completedRows.length === 0 ? (
            <EmptyState title="No completed requests" description="Approved correct/delete requests appear here." />
          ) : (
            <div className="space-y-3">
              {completedRows.map((row) => {
                const rollback = getRollbackState(row);
                return (
                  <div key={row._id} className="rounded-lg border border-ds-border bg-slate-900 p-3">
                    <p className="text-sm font-semibold text-slate-100">
                      ✅ APPROVED {title(row.type)} {row.user?.fullName || 'User'}
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      {row.type === 'correct'
                        ? `${row.extractedField || 'Field'} updated to: ${row.extractedNewValue || '—'}`
                        : `Deleted fields: ${(row.extractedFields || []).join(', ') || '—'}`}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Approved: {row.processedAt ? dayjs(row.processedAt).format('DD MMM YYYY') : '—'}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <p className={`text-xs ${rollback.available ? 'text-amber-300' : 'text-slate-500'}`}>
                        {rollback.available ? `⏱️ ${rollback.text}` : `🔒 ${rollback.text}`}
                      </p>
                      {rollback.available ? (
                        <button
                          className="rounded bg-indigo-500 px-3 py-1 text-xs"
                          onClick={() => setRollbackTarget({ row, snapshot: rollback.snapshot })}
                        >
                          ↩️ Rollback This
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {selected ? (
        <Card title={selected.type === 'delete' ? 'Review Delete Request' : 'Review Correct Request'}>
          {selected.type === 'delete' ? (
            <div className="space-y-3 text-sm">
              <p>{selected.user?.fullName} has requested deletion of:</p>
              <div className="space-y-1">
                {DELETABLE.map((field) => (
                  <label key={field} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={deleteSelection.includes(field)}
                      disabled={selected.status === 'auto_approved'}
                      onChange={(event) => {
                        if (event.target.checked) {
                          setDeleteSelection((prev) => [...new Set([...prev, field])]);
                        } else {
                          setDeleteSelection((prev) => prev.filter((item) => item !== field));
                        }
                      }}
                    />
                    <span>{title(field)}</span>
                    {(selected.extractedFields || []).includes(field) ? <span className="text-xs text-indigo-300">(requested)</span> : null}
                  </label>
                ))}
              </div>
              <p className="text-xs text-slate-400">Cannot be deleted:</p>
              <ul className="text-xs text-slate-500">
                {NON_DELETABLE.map((item) => (
                  <li key={item.field}>✗ {title(item.field)} — {item.reason}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {selected.type === 'correct' ? (
            <div className="grid gap-3 text-sm md:grid-cols-2">
              <div>
                <p className="text-xs text-slate-400">AI detected correction</p>
                <p>Field: {selected.extractedField || 'address'}</p>
                <p>Current value: {selected.extractedCurrentValue || selected.user?.[selected.extractedField] || '—'}</p>
                <p>Suggested new value: {selected.extractedNewValue || '—'}</p>
                <p>AI Confidence: {selected.aiConfidence || 0}%</p>
              </div>
              <div className="space-y-2">
                <input
                  className="w-full rounded border border-ds-border bg-slate-900 px-3 py-2"
                  value={correctForm.field}
                  onChange={(event) => setCorrectForm((prev) => ({ ...prev, field: event.target.value }))}
                  placeholder="Field"
                />
                <input
                  className="w-full rounded border border-ds-border bg-slate-900 px-3 py-2"
                  value={correctForm.newValue}
                  onChange={(event) => setCorrectForm((prev) => ({ ...prev, newValue: event.target.value }))}
                  placeholder="New value"
                />
              </div>
            </div>
          ) : null}

          <textarea
            className="mt-3 w-full rounded border border-ds-border bg-slate-900 px-3 py-2"
            placeholder="Admin note"
            value={adminNote}
            onChange={(event) => setAdminNote(event.target.value)}
          />

          <div className="mt-3 flex gap-2">
            {selected.status === 'pending' ? (
              <>
                <button className="rounded bg-emerald-600 px-4 py-2 text-sm" onClick={approve}>
                  {selected.type === 'delete' ? 'Confirm Deletion' : 'Confirm Correction'}
                </button>
                <button className="rounded bg-rose-600 px-4 py-2 text-sm" onClick={reject}>
                  Reject Request
                </button>
              </>
            ) : null}
            <button className="rounded bg-slate-700 px-4 py-2 text-sm" onClick={closeModal}>Close</button>
          </div>
        </Card>
      ) : null}

      {rollbackTarget ? (
        <Card title="↩️ Confirm Rollback">
          <div className="space-y-2 text-sm">
            <p>
              Action: {rollbackTarget.row.type === 'correct'
                ? `${rollbackTarget.row.extractedField || 'Field'} correction for ${rollbackTarget.row.user?.fullName || 'user'}`
                : `Deletion for ${rollbackTarget.row.user?.fullName || 'user'}`}
            </p>
            <p>
              Will restore: {rollbackTarget.row.type === 'correct'
                ? `${rollbackTarget.row.extractedField || 'field'} = "${rollbackTarget.snapshot?.snapshotData?.oldValue ?? '—'}"`
                : Object.keys(rollbackTarget.snapshot?.snapshotData?.deletedFields || {}).join(', ') || 'Deleted values'}
            </p>
            <label className="text-xs text-slate-400">Reason for rollback (required)</label>
            <textarea
              className="w-full rounded border border-ds-border bg-slate-900 px-3 py-2"
              value={rollbackReason}
              onChange={(event) => setRollbackReason(event.target.value)}
            />
            <p className="text-xs text-amber-300">⚠️ This action will be logged in audit trail</p>
          </div>
          <div className="mt-3 flex gap-2">
            <button
              className="rounded bg-slate-700 px-4 py-2 text-sm"
              onClick={() => {
                setRollbackTarget(null);
                setRollbackReason('');
              }}
            >
              Cancel
            </button>
            <button className="rounded bg-indigo-600 px-4 py-2 text-sm" onClick={performRollback}>
              Confirm Rollback
            </button>
          </div>
        </Card>
      ) : null}
    </div>
  );
};
