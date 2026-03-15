import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';

const title = (value = '') =>
  String(value)
    .replace(/_/g, ' ')
    .replace(/(^\w)/, (char) => char.toUpperCase());

const actionIcon = {
  correct: '✏️',
  delete: '🗑️',
  inventory: '🗂️'
};

const actionBadge = {
  correct: 'bg-amber-500/20 text-amber-300',
  delete: 'bg-rose-500/20 text-rose-300',
  inventory: 'bg-indigo-500/20 text-indigo-300'
};

const timeRemaining = (expiresAt) => {
  const diffHours = dayjs(expiresAt).diff(dayjs(), 'hour', true);
  if (diffHours <= 0) return 'Expired';
  if (diffHours > 48) return `${Math.floor(diffHours / 24)} days remaining`;
  return `${Math.floor(diffHours)} hours remaining`;
};

const whatChangedText = (snapshot) => {
  if (snapshot.actionType === 'correct') {
    const { field, oldValue, newValue } = snapshot.snapshotData || {};
    return `${field || 'field'} changed: ${oldValue ?? '—'} → ${newValue ?? '—'}`;
  }
  if (snapshot.actionType === 'delete') {
    const fields = Object.keys(snapshot.snapshotData?.deletedFields || {});
    return `Deleted: ${fields.join(', ') || 'No fields captured'}`;
  }
  if (snapshot.actionType === 'inventory') {
    return `${snapshot.snapshotData?.previousInventory?.datasetName || 'Dataset'} updated`;
  }
  return 'Change detected';
};

const restoreText = (snapshot) => {
  if (snapshot.actionType === 'correct') {
    const { field, oldValue } = snapshot.snapshotData || {};
    return `${field || 'field'} = "${oldValue ?? '—'}"`;
  }
  if (snapshot.actionType === 'delete') {
    const deleted = snapshot.snapshotData?.deletedFields || {};
    return Object.keys(deleted)
      .map((field) => `${field}: ${deleted[field] ?? '—'}`)
      .join(', ');
  }
  return 'Previous inventory state';
};

export const RollbackPage = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('available');
  const [selected, setSelected] = useState(null);
  const [rollbackReason, setRollbackReason] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/rollback');
      setRows(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const availableRows = useMemo(
    () => rows.filter((row) => row.status === 'available' && dayjs(row.expiresAt).isAfter(dayjs())),
    [rows]
  );

  const historyRows = useMemo(
    () => rows.filter((row) => row.status === 'rolled_back' || row.status === 'expired'),
    [rows]
  );

  const stats = useMemo(() => {
    const available = availableRows.length;
    const rolledBackToday = rows.filter(
      (row) => row.status === 'rolled_back' && row.rolledBackAt && dayjs(row.rolledBackAt).isSame(dayjs(), 'day')
    ).length;
    const expired = rows.filter((row) => row.status === 'expired').length;
    return { available, rolledBackToday, expired };
  }, [availableRows, rows]);

  const onConfirmRollback = async () => {
    if (!selected?._id) return;
    if (!rollbackReason.trim()) {
      toast.error('Reason for rollback is required');
      return;
    }

    try {
      const { data } = await api.post(`/rollback/${selected._id}`, { rollbackReason: rollbackReason.trim() });
      toast.success(`✅ Rollback successful! ${data.message}`);
      setSelected(null);
      setRollbackReason('');
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Rollback failed');
    }
  };

  return (
    <div className="space-y-4">
      <Card title="Rollback Center">
        <p className="text-sm text-slate-400">Undo recent data changes within the allowed time window</p>
      </Card>

      <div className="grid gap-3 md:grid-cols-3">
        <Card title="Available">
          <p className="text-2xl font-bold text-emerald-300">{stats.available}</p>
          <p className="text-sm text-slate-400">Rollback(s)</p>
        </Card>
        <Card title="Rolled Back">
          <p className="text-2xl font-bold text-indigo-300">{stats.rolledBackToday}</p>
          <p className="text-sm text-slate-400">Today</p>
        </Card>
        <Card title="Expired">
          <p className="text-2xl font-bold text-slate-300">{stats.expired}</p>
          <p className="text-sm text-slate-400">Total</p>
        </Card>
      </div>

      <div className="flex gap-2">
        <button
          className={`rounded-lg px-4 py-2 text-sm ${activeTab === 'available' ? 'bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white' : 'bg-slate-800 text-slate-300'}`}
          onClick={() => setActiveTab('available')}
        >
          Available Rollbacks
        </button>
        <button
          className={`rounded-lg px-4 py-2 text-sm ${activeTab === 'history' ? 'bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white' : 'bg-slate-800 text-slate-300'}`}
          onClick={() => setActiveTab('history')}
        >
          Rollback History
        </button>
      </div>

      <Card title={activeTab === 'available' ? 'Available Rollbacks' : 'Rollback History'}>
        {loading ? (
          <LoadingState />
        ) : activeTab === 'available' ? (
          availableRows.length === 0 ? (
            <EmptyState title="No available rollbacks" description="Rollback snapshots appear here when within window." />
          ) : (
            <div className="space-y-3">
              {availableRows.map((row) => (
                <div key={row._id} className="rounded-xl border border-ds-border bg-ds-secondary/40 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-100">
                        {actionIcon[row.actionType] || '↩️'}{' '}
                        <span className={`rounded-full px-2 py-1 text-xs ${actionBadge[row.actionType] || 'bg-slate-700 text-slate-100'}`}>
                          {title(row.actionType)}
                        </span>{' '}
                        {row.affectedUserId?.fullName || row.snapshotData?.previousInventory?.ownerDepartment || 'Unknown'}
                      </p>
                      <p className="text-xs text-slate-300">{whatChangedText(row)}</p>
                      <p className="text-xs text-slate-400">
                        Changed by: {row.performedBy?.fullName || 'System'} • {dayjs(row.createdAt).format('DD MMM YYYY, hh:mm A')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-amber-300">⏱️ {timeRemaining(row.expiresAt)}</p>
                      <button className="mt-2 rounded bg-indigo-500 px-3 py-1 text-xs" onClick={() => setSelected(row)}>
                        ↩️ Rollback
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : historyRows.length === 0 ? (
          <EmptyState title="No rollback history" description="Performed and expired rollback records appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-400">
                <tr>
                  <th className="p-2">Action Type</th>
                  <th className="p-2">Affected User</th>
                  <th className="p-2">What Was Restored</th>
                  <th className="p-2">Rolled Back By</th>
                  <th className="p-2">Rolled Back At</th>
                  <th className="p-2">Reason</th>
                  <th className="p-2">Original Change Date</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((row) => (
                  <tr key={row._id} className="border-t border-ds-border">
                    <td className="p-2">{title(row.actionType)}</td>
                    <td className="p-2">{row.affectedUserId?.fullName || '—'}</td>
                    <td className="p-2">{restoreText(row)}</td>
                    <td className="p-2">{row.rolledBackBy?.fullName || '—'}</td>
                    <td className="p-2">{row.rolledBackAt ? dayjs(row.rolledBackAt).format('DD MMM YYYY, hh:mm A') : '—'}</td>
                    <td className="p-2">{row.rollbackReason || '—'}</td>
                    <td className="p-2">{dayjs(row.createdAt).format('DD MMM YYYY, hh:mm A')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected ? (
        <Card title="↩️ Confirm Rollback">
          <div className="space-y-2 text-sm">
            <p>You are about to undo this change:</p>
            <p>Action: {whatChangedText(selected)}</p>
            <p>Will restore: {restoreText(selected)}</p>
            <p>Current value: latest persisted value</p>
            <label className="block text-xs text-slate-400">Reason for rollback (required)</label>
            <textarea
              className="h-24 w-full rounded border border-ds-border bg-slate-900 px-3 py-2"
              value={rollbackReason}
              onChange={(event) => setRollbackReason(event.target.value)}
            />
            <p className="text-xs text-amber-300">⚠️ This action will be logged in audit trail</p>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="rounded bg-slate-700 px-4 py-2 text-sm" onClick={() => setSelected(null)}>Cancel</button>
            <button className="rounded bg-indigo-600 px-4 py-2 text-sm" onClick={onConfirmRollback}>Confirm Rollback</button>
          </div>
        </Card>
      ) : null}
    </div>
  );
};
