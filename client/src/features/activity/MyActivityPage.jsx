import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';

const ACTION_ICONS = {
  consent_granted: '🟢',
  request_approved: '🟢',
  consent_revoked: '🔴',
  request_rejected: '🔴',
  request_submitted: '🟡',
  login: '🔵',
  data_change_reversed: '↩️'
};

const ACTIONS = [
  'all',
  'consent_granted',
  'request_approved',
  'consent_revoked',
  'request_rejected',
  'request_submitted',
  'login',
  'data_change_reversed'
];

const normalizeAction = (value) => String(value || '').toLowerCase().replace(/\s+/g, '_');

export const MyActivityPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('all');

  const load = async () => {
    setLoading(true);
    try {
      const params = actionFilter === 'all' ? {} : { action: actionFilter };
      const { data } = await api.get('/audit-logs/me', { params });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [actionFilter]);

  const grouped = useMemo(() => {
    const today = [];
    const yesterday = [];
    const older = [];

    logs.forEach((log) => {
      const created = dayjs(log.createdAt);
      if (created.isSame(dayjs(), 'day')) today.push(log);
      else if (created.isSame(dayjs().subtract(1, 'day'), 'day')) yesterday.push(log);
      else older.push(log);
    });

    return { today, yesterday, older };
  }, [logs]);

  const renderRows = (rows) => (
    <div className="space-y-2">
      {rows.map((log) => {
        const actionKey = normalizeAction(log.action);
        return (
          <div key={log._id} className="rounded-lg border border-ds-border bg-slate-900 p-3">
            <p className="text-sm font-medium text-slate-100">
              {ACTION_ICONS[actionKey] || '⚪'} {log.action}
            </p>
            <p className="text-xs text-slate-400">
              {log.module} • {dayjs(log.createdAt).format('DD MMM YYYY, hh:mm A')}
            </p>
            {log.details ? <p className="mt-1 whitespace-pre-line text-xs text-slate-300">{log.details}</p> : null}
          </div>
        );
      })}
    </div>
  );

  return (
    <Card title="My Activity" action={
      <select
        className="rounded-lg border border-ds-border bg-ds-secondary px-2 py-1 text-sm"
        value={actionFilter}
        onChange={(e) => setActionFilter(e.target.value)}
      >
        {ACTIONS.map((action) => (
          <option key={action} value={action}>{action}</option>
        ))}
      </select>
    }>
      {loading ? (
        <LoadingState />
      ) : (
        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-300">Today</h3>
            {grouped.today.length ? renderRows(grouped.today) : <p className="text-xs text-slate-500">No activity today</p>}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-300">Yesterday</h3>
            {grouped.yesterday.length ? renderRows(grouped.yesterday) : <p className="text-xs text-slate-500">No activity yesterday</p>}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-300">Older</h3>
            {grouped.older.length ? renderRows(grouped.older) : <p className="text-xs text-slate-500">No older activity</p>}
          </div>
        </div>
      )}
    </Card>
  );
};
