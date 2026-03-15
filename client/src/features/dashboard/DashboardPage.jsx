import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts';
import { AlertTriangle, ClipboardList, ShieldCheck } from 'lucide-react';
import { Database, Shield, ShieldAlert } from 'lucide-react';
import { toast } from 'react-toastify';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../auth/AuthContext';

export const DashboardPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [securityStatus, setSecurityStatus] = useState(null);
  const [submittingConcern, setSubmittingConcern] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        if (user?.role === 'end_user') {
          const [dashboardRes, securityRes] = await Promise.all([
            api.get('/dashboard'),
            api.get(`/breach-risk/alerts/${user.id || user._id}`)
          ]);
          setData(dashboardRes.data);
          setSecurityStatus(securityRes.data);
        } else {
          const response = await api.get('/dashboard');
          setData(response.data);
        }
      } finally {
        setLoading(false);
      }
    };
    load();

    const intervalId = setInterval(load, 20000);
    return () => clearInterval(intervalId);
  }, []);

  if (loading) return <LoadingState label="Loading compliance dashboard..." />;
  if (!data) return <EmptyState title="No dashboard data" description="Start with inventory and request modules." />;

  const now = new Date();
  const dayLabel = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  if (user?.role === 'end_user') {
    const state = securityStatus?.state || 'all_safe';
    const banner = securityStatus?.banner || {};
    const systems = securityStatus?.systems || [];
    const totalSystems = systems.length;
    const totalFields = systems.reduce((sum, system) => sum + (system.fields?.length || 0), 0);
    const encryptedFields = systems.reduce(
      (sum, system) => sum + (system.fields || []).filter((field) => field.encrypted).length,
      0
    );
    const attentionFields = Math.max(0, totalFields - encryptedFields);

    const bannerClass =
      state === 'active_breach'
        ? 'border-red-500/50 bg-red-500/10 text-red-200'
        : state === 'risk_notice'
          ? 'border-amber-500/50 bg-amber-500/10 text-amber-200'
          : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200';

    const concernText =
      'I am concerned about the security of my personal data. My email, phone and aadhaar are stored in systems that are not fully encrypted. Please provide details about the security measures in place to protect my data and confirm that appropriate encryption will be enabled.';

    const submitConcern = async () => {
      setSubmittingConcern(true);
      try {
        const { data: rightsRows } = await api.get('/rights');
        const today = new Date();
        const alreadySubmittedToday = (rightsRows || []).some((row) => {
          const created = new Date(row.createdAt);
          return (
            row.requestText === concernText &&
            created.getFullYear() === today.getFullYear() &&
            created.getMonth() === today.getMonth() &&
            created.getDate() === today.getDate()
          );
        });

        if (alreadySubmittedToday) {
          toast.info('You have already submitted a concern today. Check My Requests for status.');
          setTimeout(() => navigate('/rights-requests'), 2000);
          return;
        }

        await api.post('/rights', { requestText: concernText });
        toast.success('✅ Your concern has been submitted. The Data Protection Officer will respond within 72 hours.');
        setTimeout(() => navigate('/rights-requests'), 2000);
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to submit concern');
      } finally {
        setSubmittingConcern(false);
      }
    };

    return (
      <div className="space-y-4">
        <Card>
          <div className="aurora-sweep rounded-2xl border border-blue-500/25 bg-[linear-gradient(135deg,#1d4ed8,#1e3a8a)] p-7 shadow-[0_10px_24px_rgba(37,99,235,0.2)]">
            <p className="text-2xl font-bold text-white">{greeting}, {user?.fullName?.split(' ')[0]}! 👋</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="ds-badge ds-badge-info">{user?.role}</span>
              <span className="text-sm text-blue-100">{dayLabel}</span>
            </div>
            <p className="mt-3 text-sm text-blue-100">Track your security status, manage rights requests, and monitor data usage in one place.</p>
          </div>
        </Card>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Card title="My Security Status">
              <div className={`rounded-lg border px-4 py-3 ${bannerClass}`}>
                <p className="font-semibold">{banner.title || '✅ Your Data Is Protected'}</p>
                <p className="mt-1 text-sm">{banner.message || 'All systems storing your personal data are compliant and encrypted.'}</p>
                {banner.affectedFields?.length ? (
                  <p className="mt-1 text-xs">Affected data: {banner.affectedFields.join(', ')}</p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="rounded bg-slate-800 px-3 py-1 text-xs text-slate-100" onClick={() => setSelectedAlert(securityStatus)}>
                    View Details
                  </button>

                  {state !== 'all_safe' ? (
                    <button className="rounded bg-[linear-gradient(135deg,#2563eb,#60a5fa)] px-3 py-1 text-xs text-white disabled:opacity-70" onClick={submitConcern} disabled={submittingConcern}>
                      {submittingConcern ? 'Submitting...' : 'Submit Rights Request'}
                    </button>
                  ) : null}

                  <button className="rounded bg-[linear-gradient(135deg,#059669,#10b981)] px-3 py-1 text-xs text-white" onClick={() => navigate('/rights-requests')}>
                    My Requests
                  </button>
                </div>
              </div>
            </Card>
          </div>

          <Card title="Quick Actions">
            <div className="space-y-2">
              <button className="w-full rounded bg-[linear-gradient(135deg,#2563eb,#60a5fa)] px-3 py-2 text-sm text-white" onClick={() => navigate('/rights-requests')}>
                Open My Requests
              </button>
              <button className="w-full rounded bg-slate-800 px-3 py-2 text-sm text-slate-100" onClick={() => navigate('/data-flow')}>
                View Data Flow Map
              </button>
              <button className="w-full rounded bg-slate-800 px-3 py-2 text-sm text-slate-100" onClick={() => navigate('/profile')}>
                View My Profile
              </button>
            </div>
          </Card>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card title="Systems">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-3xl font-bold text-indigo-300">{totalSystems}</p>
                <p className="mt-1 text-xs text-slate-400">Systems storing your data</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white">
                <Database className="h-5 w-5" />
              </span>
            </div>
          </Card>
          <Card title="Protected Fields">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-3xl font-bold text-emerald-300">{encryptedFields}</p>
                <p className="mt-1 text-xs text-slate-400">Encrypted or compliant fields</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#059669,#10b981)] text-white">
                <Shield className="h-5 w-5" />
              </span>
            </div>
          </Card>
          <Card title="Need Attention">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-3xl font-bold text-amber-300">{attentionFields}</p>
                <p className="mt-1 text-xs text-slate-400">Fields requiring stronger controls</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#d97706,#f59e0b)] text-white">
                <ShieldAlert className="h-5 w-5" />
              </span>
            </div>
          </Card>
        </div>

        {selectedAlert ? (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="w-full max-w-3xl">
              <Card title="🔒 Your Data Security Details">
                <div className="max-h-[70vh] space-y-2 overflow-y-auto text-sm text-slate-300">
                  <p className="text-xs font-semibold text-slate-400">AFFECTED SYSTEMS</p>
                  {(selectedAlert?.systems || []).map((system) => (
                    <div key={system.id} className="rounded border border-ds-border bg-slate-950 p-2">
                      <p className="font-medium text-slate-100">{system.datasetName}</p>
                      <p className="text-xs text-slate-400">Your data stored here:</p>
                      <ul className="mt-1 list-inside list-disc text-xs">
                        {(system.fields || []).map((field) => (
                          <li key={field.field}>
                            {field.field} — {field.encrypted ? 'encrypted ✅' : 'not encrypted ⚠️'}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}

                  <p className="mt-2 text-xs font-semibold text-slate-400">WHAT THIS MEANS</p>
                  <p className="text-xs">Your personal data may be stored without full encryption. Access is restricted, but stronger encryption is recommended.</p>

                  <p className="mt-2 text-xs font-semibold text-slate-400">WHAT YOU CAN DO</p>
                  <ul className="list-inside list-disc text-xs">
                    <li>Submit a concern to your DPO</li>
                    <li>Request details about data protection</li>
                    <li>Ask for confirmation of security measures in place</li>
                  </ul>
                </div>
                <div className="mt-3 flex gap-2">
                  <button className="rounded bg-slate-700 px-3 py-1 text-xs" onClick={() => setSelectedAlert(null)}>Close</button>
                  <button className="rounded bg-indigo-600 px-3 py-1 text-xs disabled:opacity-70" onClick={submitConcern} disabled={submittingConcern || state === 'all_safe'}>
                    {submittingConcern ? 'Submitting...' : 'Submit Concern'}
                  </button>
                </div>
              </Card>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="aurora-sweep rounded-2xl border border-blue-500/25 bg-[linear-gradient(135deg,#1d4ed8,#1e3a8a)] p-7 shadow-[0_10px_24px_rgba(37,99,235,0.2)]">
          <p className="text-2xl font-bold text-white">{greeting}, {user?.fullName?.split(' ')[0]}! 👋</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="ds-badge ds-badge-info">{user?.role}</span>
            <span className="text-sm text-blue-100">{dayLabel}</span>
          </div>
          <p className="mt-3 text-sm text-blue-100">Here is your live compliance overview and operational workload.</p>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Compliance Health Score">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-4xl font-bold text-indigo-300">{data.healthScore}</p>
              <p className="mt-2 text-xs text-slate-400">Risk: {data.riskIndicator}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>
        </Card>
        <Card title="Pending Requests">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-4xl font-bold">{data.pendingRequests.length}</p>
              <p className="mt-2 text-xs text-slate-400">Awaiting review</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white">
              <ClipboardList className="h-5 w-5" />
            </div>
          </div>
        </Card>
        <Card title="High-Risk Datasets">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-4xl font-bold">{data.riskEntries.filter((entry) => entry.score >= 70).length}</p>
              <p className="mt-2 text-xs text-slate-400">Need immediate action</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[linear-gradient(135deg,#d97706,#f59e0b)] text-white">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
        </Card>
      <Card title="Breach Risk">
        <ul className="space-y-1 text-sm text-slate-300">
          <li>Overall Compliance: {data.breachOverview?.overallComplianceScore ?? 0}/100</li>
          <li>Critical Datasets: {data.breachOverview?.criticalDatasets ?? 0}</li>
          <li>Active Breaches: {data.breachOverview?.activeBreaches ?? 0}</li>
        </ul>
        <button className="mt-3 rounded bg-indigo-500 px-3 py-1 text-sm" onClick={() => navigate('/breach-risk')}>
          View Breach Risk
        </button>
      </Card>
      <Card title="Risk Distribution">
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.riskEntries}>
              <XAxis dataKey="datasetName" hide />
              <YAxis />
              <Tooltip />
              <Bar dataKey="score" fill="#6366F1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Pending Queue">
        {data.pendingRequests.length === 0 ? (
          <EmptyState title="No pending requests" description="Everything is up to date." />
        ) : (
          <ul className="space-y-2 text-sm">
            {data.pendingRequests.map((request) => (
              <li key={request._id} className="rounded-lg border border-ds-border p-2">
                {request.user?.fullName} — {request.type}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Rights Auto Processed Today">
        <ul className="space-y-1 text-sm text-slate-300">
          <li>Access: {data.autoProcessedToday?.access ?? 0}</li>
          <li>Portability: {data.autoProcessedToday?.portability ?? 0}</li>
          <li>Correct (High Confidence): {data.autoProcessedToday?.correct ?? 0}</li>
        </ul>
      </Card>
      <Card title="Needs Your Attention">
        <ul className="space-y-1 text-sm text-slate-300">
          <li>Delete Pending: {data.needsAttention?.deletePending ?? 0}</li>
          <li>Correct Pending (Low Confidence): {data.needsAttention?.correctPendingLowConfidence ?? 0}</li>
          <li className="text-xs text-slate-400">Manual queue uses 72h SLA timers.</li>
        </ul>
      </Card>
      <Card title="Recent Audit Logs">
        <ul className="space-y-2 text-sm">
          {data.recentAuditLogs.slice(0, 6).map((log) => (
            <li key={log._id} className="rounded-lg border border-ds-border p-2">
              {log.module}: {log.action}
            </li>
          ))}
        </ul>
      </Card>
      </div>
    </div>
  );
};
