import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../auth/AuthContext';

const statusClass = {
  critical: 'text-red-300',
  high_risk: 'text-orange-300',
  medium_risk: 'text-amber-300',
  low_risk: 'text-emerald-300',
  compliant: 'text-emerald-300'
};

const barClass = {
  critical: 'bg-[linear-gradient(90deg,#dc2626,#ef4444)]',
  high: 'bg-[linear-gradient(90deg,#d97706,#f59e0b)]',
  medium: 'bg-[linear-gradient(90deg,#2563eb,#60a5fa)]',
  low: 'bg-[linear-gradient(90deg,#059669,#10b981)]'
};

export const BreachRiskPage = () => {
  const { user } = useAuth();
  const [report, setReport] = useState([]);
  const [orgScore, setOrgScore] = useState(0);
  const [summary, setSummary] = useState({ critical: 0, medium: 0, compliant: 0, activeBreaches: 0 });
  const [loading, setLoading] = useState(true);
  const [fixTarget, setFixTarget] = useState(null);
  const [flagTarget, setFlagTarget] = useState(null);
  const [fixForm, setFixForm] = useState({ encryptionEnabled: false, accessControl: 'basic', consentCoveragePercent: 70 });
  const [breachForm, setBreachForm] = useState({ description: '', affectedFields: [], severity: 'high' });
  const [historyTarget, setHistoryTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/breach-risk');
      setReport(data.datasets || []);
      setOrgScore(data.orgScore || 0);
      setSummary(data.summary || { critical: 0, medium: 0, compliant: 0, activeBreaches: 0 });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load breach risk report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onOpenFix = (dataset) => {
    if (user?.role !== 'admin') {
      toast.info('Only admins can apply quick fixes');
      return;
    }
    setFixTarget(dataset);
    setFixForm({
      encryptionEnabled: Boolean(dataset?.breakdown?.find((f) => f.factor === 'Encryption Status')?.points === 0),
      accessControl: dataset?.accessControl || 'basic',
      consentCoveragePercent: 70
    });
  };

  const onOpenFlag = (dataset) => {
    if (user?.role !== 'admin') {
      toast.info('Only admins can flag breaches');
      return;
    }

    setFlagTarget(dataset);
    setBreachForm({ description: '', affectedFields: [], severity: 'high' });
  };

  const onOpenHistory = (dataset) => {
    setHistoryTarget(dataset);
  };

  const applyFix = async () => {
    if (!fixTarget) return;
    try {
      await api.post(`/breach-risk/${fixTarget.id}/fix`, fixForm);
      toast.success('Risk controls updated successfully');
      setFixTarget(null);
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to apply fixes');
    }
  };

  const toggleField = (field) => {
    setBreachForm((prev) => ({
      ...prev,
      affectedFields: prev.affectedFields.includes(field)
        ? prev.affectedFields.filter((item) => item !== field)
        : [...prev.affectedFields, field]
    }));
  };

  const flagBreach = async () => {
    if (!flagTarget) return;
    if (!breachForm.description.trim()) {
      toast.error('Description is required');
      return;
    }
    try {
      await api.post(`/breach-risk/${flagTarget.id}/flag-breach`, breachForm);
      toast.success('Breach flagged and users notified');
      setFlagTarget(null);
      setBreachForm({ description: '', affectedFields: [], severity: 'high' });
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to flag breach');
    }
  };

  const resolveBreach = async (dataset) => {
    const resolutionNote = window.prompt('Resolution note:');
    if (!resolutionNote || !resolutionNote.trim()) return;
    try {
      await api.post(`/breach-risk/${dataset.id}/resolve-breach`, { resolutionNote: resolutionNote.trim() });
      toast.success('Breach marked as resolved');
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to resolve breach');
    }
  };

  const previewScore = (() => {
    if (!fixTarget) return null;
    let next = 0;
    if (fixTarget.overallClassification === 'sensitive') next += 40;
    else if (fixTarget.overallClassification === 'pii') next += 30;
    else if (fixTarget.overallClassification === 'financial') next += 20;
    if (!fixForm.encryptionEnabled) next += 25;
    if (fixForm.consentCoveragePercent < 50) next += 20;
    else if (fixForm.consentCoveragePercent < 70) next += 10;
    if (fixForm.accessControl === 'none') next += 15;
    else if (fixForm.accessControl === 'basic') next += 8;
    return next;
  })();

  return (
    <div className="space-y-4">
      <Card title="Breach Risk Dashboard">
        <div className="rounded-2xl border border-ds-border bg-[linear-gradient(135deg,#0d1529,#1e2d45)] p-6">
          <p className="text-sm text-slate-300">Overall Compliance Score</p>
          <p className="mt-2 text-5xl font-extrabold text-transparent bg-clip-text bg-[linear-gradient(135deg,#3b82f6,#60a5fa)]">{orgScore}/100</p>
          <div className="mt-2 h-2 rounded bg-slate-700">
            <div className="h-2 rounded bg-[linear-gradient(90deg,#2563eb,#60a5fa)]" style={{ width: `${Math.max(0, Math.min(100, orgScore))}%` }} />
          </div>
          <div className="mt-3 space-y-1 text-sm text-slate-300">
            <p>🔴 Critical: {summary.critical} datasets</p>
            <p>🟡 Medium: {summary.medium} datasets</p>
            <p>🟢 Compliant: {summary.compliant} datasets</p>
            <p>🚨 Active Breaches: {summary.activeBreaches}</p>
          </div>
        </div>
      </Card>

      <Card title="Dataset Risk Analysis">
        {loading ? (
          <LoadingState />
        ) : report.length === 0 ? (
          <EmptyState title="No risk report" description="Create inventory datasets to score risk." />
        ) : (
          <div className="space-y-3">
            {report.map((item) => (
              <div key={item.id} className="rounded-lg border border-ds-border bg-slate-900 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-100">{item.datasetName}</p>
                    <p className="text-xs text-slate-400">{item.ownerDepartment} • {item.status}</p>
                  </div>
                  <p className={`text-lg font-semibold ${statusClass[item.status] || 'text-slate-200'}`}>{item.score}/100</p>
                </div>

                <div className="mt-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-300">RISK BREAKDOWN</p>
                  {(item.breakdown || []).map((row, idx) => (
                    <div key={`${row.factor}-${idx}`}>
                      <div className="mb-1 flex items-center justify-between text-xs text-slate-300">
                        <span>{row.factor}</span>
                        <span>{row.points}/{row.maxPoints}</span>
                      </div>
                      <div className="h-2 rounded bg-ds-secondary">
                        <div
                          className={`h-2 rounded ${barClass[row.severity] || 'bg-indigo-500'}`}
                          style={{ width: `${Math.max(3, (row.points / Math.max(1, row.maxPoints)) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-3">
                  <p className="text-xs font-semibold text-slate-300">RECOMMENDATIONS</p>
                  <ul className="mt-1 list-inside list-disc text-xs text-slate-300">
                    {(item.recommendations || []).length ? item.recommendations.map((rec, index) => <li key={index}>{rec}</li>) : <li>No immediate action needed</li>}
                  </ul>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    className="rounded bg-indigo-500 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => onOpenFix(item)}
                    disabled={user?.role !== 'admin'}
                    title={user?.role !== 'admin' ? 'Admin only' : 'Quick fix risk factors'}
                  >
                    ⚡ Quick Fix
                  </button>
                  <button
                    className="rounded bg-[linear-gradient(135deg,#dc2626,#ef4444)] px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => onOpenFlag(item)}
                    disabled={user?.role !== 'admin'}
                    title={user?.role !== 'admin' ? 'Admin only' : 'Flag breach and notify users'}
                  >
                    🚨 Flag Breach
                  </button>
                  <button className="rounded bg-slate-700 px-3 py-1 text-xs" onClick={() => onOpenHistory(item)}>📋 History</button>
                </div>

                {item.breachStatus === 'investigating' ? (
                  <div className="mt-3 rounded border border-rose-500/50 bg-rose-500/10 p-2 text-xs text-rose-200">
                    <p>🚨 BREACH FLAGGED • INVESTIGATING</p>
                    <p>Flagged: {item.breachFlaggedAt ? new Date(item.breachFlaggedAt).toLocaleString() : '—'}</p>
                    <button className="mt-2 rounded bg-slate-800 px-3 py-1 text-xs" onClick={() => resolveBreach(item)}>Mark as Resolved</button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      {fixTarget ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
        <div className="w-full max-w-2xl">
        <Card title={`Fix Risk Factors — ${fixTarget.datasetName}`}>
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-slate-400">Encryption</p>
              <div className="mt-1 flex gap-4">
                <label><input type="radio" checked={!fixForm.encryptionEnabled} onChange={() => setFixForm((prev) => ({ ...prev, encryptionEnabled: false }))} /> Not Encrypted</label>
                <label><input type="radio" checked={fixForm.encryptionEnabled} onChange={() => setFixForm((prev) => ({ ...prev, encryptionEnabled: true }))} /> Encrypted</label>
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-400">Access Control</p>
              <div className="mt-1 flex gap-4">
                {['none', 'basic', 'strict'].map((level) => (
                  <label key={level}><input type="radio" checked={fixForm.accessControl === level} onChange={() => setFixForm((prev) => ({ ...prev, accessControl: level }))} /> {level}</label>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-400">Consent Coverage: {fixForm.consentCoveragePercent}%</p>
              <input type="range" min="0" max="100" value={fixForm.consentCoveragePercent} onChange={(e) => setFixForm((prev) => ({ ...prev, consentCoveragePercent: Number(e.target.value) }))} className="w-full" />
            </div>
            <p className="text-sm text-indigo-200">New Score Preview: {fixTarget.score} → {previewScore}</p>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="rounded bg-slate-700 px-3 py-1 text-sm" onClick={() => setFixTarget(null)}>Cancel</button>
            <button className="rounded bg-indigo-600 px-3 py-1 text-sm" onClick={applyFix}>Apply Fixes</button>
          </div>
        </Card>
        </div>
        </div>
      ) : null}

      {flagTarget ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
        <div className="w-full max-w-2xl">
        <Card title="🚨 Flag Data Breach">
          <div className="space-y-3 text-sm">
            <p>Dataset: {flagTarget.datasetName}</p>
            <textarea className="w-full rounded border border-ds-border bg-slate-900 px-3 py-2" placeholder="What happened?" value={breachForm.description} onChange={(e) => setBreachForm((prev) => ({ ...prev, description: e.target.value }))} />
            <div>
              <p className="text-xs text-slate-400">Affected Fields</p>
              <div className="mt-1 flex flex-wrap gap-3">
                {(flagTarget.availableFields || [])
                  .concat(['aadhaar', 'email', 'salary', 'phone', 'bank_account'])
                  .filter((v, i, arr) => arr.indexOf(v) === i)
                  .map((field) => (
                  <label key={field}>
                    <input type="checkbox" checked={breachForm.affectedFields.includes(field)} onChange={() => toggleField(field)} /> {field}
                  </label>
                  ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-400">Severity</p>
              <div className="mt-1 flex gap-4">
                {['low', 'medium', 'high', 'critical'].map((level) => (
                  <label key={level}><input type="radio" checked={breachForm.severity === level} onChange={() => setBreachForm((prev) => ({ ...prev, severity: level }))} /> {level}</label>
                ))}
              </div>
            </div>
            <p className="text-xs text-amber-300">⚠️ This will alert all affected users</p>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="rounded bg-slate-700 px-3 py-1 text-sm" onClick={() => setFlagTarget(null)}>Cancel</button>
            <button className="rounded bg-rose-600 px-3 py-1 text-sm" onClick={flagBreach}>Flag Breach & Notify Users</button>
          </div>
        </Card>
        </div>
        </div>
      ) : null}

      {historyTarget ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
        <div className="w-full max-w-2xl">
        <Card title={`Breach History — ${historyTarget.datasetName}`}>
          {(historyTarget.breaches || []).length ? (
            <div className="space-y-2 text-sm">
              {historyTarget.breaches.map((entry) => (
                <div key={entry._id} className="rounded border border-ds-border bg-slate-900 p-2">
                  <p className="text-slate-100">{entry.description}</p>
                  <p className="text-xs text-slate-400">
                    Severity: {entry.severity} • Status: {entry.status} • {entry.flaggedAt ? new Date(entry.flaggedAt).toLocaleString() : '—'}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No breach history for this dataset.</p>
          )}
          <div className="mt-3">
            <button className="rounded bg-slate-700 px-3 py-1 text-sm" onClick={() => setHistoryTarget(null)}>Close</button>
          </div>
        </Card>
        </div>
        </div>
      ) : null}
    </div>
  );
};
