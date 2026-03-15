import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';

const actionStyle = (action) => {
  if (action === 'rollback_performed') return 'bg-violet-500/20 text-violet-300';
  return 'bg-slate-700 text-slate-200';
};

const severityDot = (severity) => {
  if (severity === 'high' || severity === 'critical') return 'bg-rose-500 shadow-[0_0_10px_rgba(239,68,68,0.7)]';
  if (severity === 'medium') return 'bg-amber-500';
  return 'bg-emerald-500';
};

export const AuditLogsPage = () => {
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ module: '', severity: '', search: '' });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/audit-logs', { params: filters });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <Card
      title="Audit Logs"
      action={<button onClick={load} className="rounded-lg bg-indigo-500 px-3 py-1 text-sm">Apply Filters</button>}
    >
      <div className="mb-3 grid gap-2 md:grid-cols-3">
        <input
          placeholder="Module"
          className="rounded-lg border border-ds-border bg-slate-900 px-2 py-1"
          value={filters.module}
          onChange={(e) => setFilters((prev) => ({ ...prev, module: e.target.value }))}
        />
        <input
          placeholder="Severity"
          className="rounded-lg border border-ds-border bg-slate-900 px-2 py-1"
          value={filters.severity}
          onChange={(e) => setFilters((prev) => ({ ...prev, severity: e.target.value }))}
        />
        <input
          placeholder="Search action"
          className="rounded-lg border border-ds-border bg-slate-900 px-2 py-1"
          value={filters.search}
          onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
        />
      </div>
      {loading ? (
        <LoadingState />
      ) : (
        <div className="space-y-3">
          {logs.map((log, index) => (
            <div key={log._id} className="relative rounded-xl border border-ds-border bg-ds-secondary/40 p-4">
              {index !== logs.length - 1 ? <span className="absolute left-6 top-12 h-8 w-px bg-ds-border" /> : null}
              <div className="grid gap-3 md:grid-cols-[140px_auto_1fr_auto] md:items-center">
                <p className="text-xs text-slate-500">{new Date(log.createdAt).toLocaleString()}</p>
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${severityDot(log.severity)}`} />
                  <span className={`rounded-full px-2 py-1 text-xs ${actionStyle(log.action)}`}>{log.action}</span>
                </div>
                <div>
                  <p className="text-sm text-slate-100">{log.details || `${log.module} activity`}</p>
                  <p className="text-xs text-slate-400">{log.actor} • {log.module}</p>
                </div>
                <div>
                  {log.rollback?.isAvailable ? (
                    <button
                      className="rounded bg-indigo-500/20 px-2 py-1 text-xs text-indigo-300"
                      onClick={() => navigate('/rollback')}
                      title="Go to Rollback Center"
                    >
                      ↩️ Rollback
                    </button>
                  ) : <span className="text-xs text-slate-500">{log.rollback ? 'Rollback expired' : '—'}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
