import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';
import { BellRing, ChartPie, ShieldCheck } from 'lucide-react';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../auth/AuthContext';

const statusClass = {
  pending: 'ds-badge ds-badge-warning',
  active: 'ds-badge ds-badge-success',
  revoked: 'ds-badge ds-badge-danger',
  expired: 'ds-badge ds-badge-muted'
};

const formatPurpose = (value = '') =>
  String(value)
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

export const ConsentPage = () => {
  const { user } = useAuth();
  const isManager = ['admin', 'data_officer'].includes(user?.role);

  const [consents, setConsents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState(null);
  const [adminLoading, setAdminLoading] = useState(true);
  const [adminConsents, setAdminConsents] = useState([]);
  const [requestForm, setRequestForm] = useState({
    purpose: 'marketing',
    description: '',
    expiresAt: '',
    targetScope: 'all',
    email: ''
  });

  const [purposeFilter, setPurposeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('expiryDate');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);

  const PURPOSES = ['marketing', 'analytics', 'data_sharing', 'notifications', 'profiling'];
  const PAGE_SIZE = 10;

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/consents');
      setConsents(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isManager) {
      loadAdminOverview();
    } else {
      load();
    }
  }, []);

  const loadAdminOverview = async () => {
    setAdminLoading(true);
    try {
      const [overviewResponse, consentsResponse] = await Promise.all([
        api.get('/consents/admin/overview'),
        api.get('/consents')
      ]);
      setOverview(overviewResponse.data);
      setAdminConsents(consentsResponse.data || []);
    } finally {
      setAdminLoading(false);
    }
  };

  const revoke = async (id) => {
    try {
      await api.patch(`/consents/${id}/revoke`);
      toast.info('Consent revoked');
      load();
    } catch {
      toast.error('Unable to revoke consent');
    }
  };

  const grant = async (id) => {
    try {
      await api.patch(`/consents/${id}/grant`);
      toast.success('Consent granted');
      load();
    } catch {
      toast.error('Unable to grant consent');
    }
  };

  const sendConsentRequest = async (event) => {
    event.preventDefault();
    try {
      await api.post('/consents/request', requestForm);
      toast.success('Consent request sent');
      setRequestForm((prev) => ({ ...prev, description: '', email: '' }));
      loadAdminOverview();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send consent request');
    }
  };

  const rerequestConsent = async (row) => {
    try {
      const nextExpiry = dayjs().add(90, 'day').format('YYYY-MM-DD');
      await api.post('/consents/request', {
        purpose: row.purpose,
        description: `Re-request for ${row.purpose}`,
        expiresAt: nextExpiry,
        targetScope: 'specific',
        email: row.user?.email || row.userEmail
      });
      toast.success('Consent re-request sent');
      loadAdminOverview();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to re-request consent');
    }
  };

  const remindConsent = async (row) => {
    try {
      await api.post('/consents/request', {
        purpose: row.purpose,
        description: row.description || `Reminder for ${row.purpose}`,
        expiresAt: dayjs(row.expiresAt).format('YYYY-MM-DD'),
        targetScope: 'specific',
        email: row.user?.email
      });
      toast.success('Reminder sent');
      loadAdminOverview();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send reminder');
    }
  };

  const getSummary = (rows) => {
    const summary = { total: rows.length, active: 0, revoked: 0, expired: 0, pending: 0 };
    rows.forEach((row) => {
      const status = row.status || 'pending';
      if (summary[status] !== undefined) summary[status] += 1;
    });
    return summary;
  };

  const setSort = (column) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortBy(column);
    setSortOrder('asc');
  };

  const filteredSortedRows = useMemo(() => {
    const filtered = adminConsents.filter((row) => {
      const purposeOk = purposeFilter === 'all' ? true : row.purpose === purposeFilter;
      const statusOk = statusFilter === 'all' ? true : row.status === statusFilter;
      const searchOk = String(row.user?.fullName || '')
        .toLowerCase()
        .includes(search.toLowerCase().trim());
      return purposeOk && statusOk && searchOk;
    });

    const sorted = [...filtered].sort((a, b) => {
      const getValue = (row) => {
        if (sortBy === 'userName') return String(row.user?.fullName || '');
        if (sortBy === 'purpose') return String(row.purpose || '');
        if (sortBy === 'status') return String(row.status || '');
        if (sortBy === 'grantedDate') return row.grantedAt ? new Date(row.grantedAt).getTime() : 0;
        if (sortBy === 'expiryDate') return row.expiresAt ? new Date(row.expiresAt).getTime() : 0;
        return 0;
      };

      const va = getValue(a);
      const vb = getValue(b);

      if (typeof va === 'string' && typeof vb === 'string') {
        return sortOrder === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }

      return sortOrder === 'asc' ? va - vb : vb - va;
    });

    return sorted;
  }, [adminConsents, purposeFilter, statusFilter, search, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredSortedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredSortedRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const summary = getSummary(adminConsents);

  if (isManager) {
    if (adminLoading) return <LoadingState label="Loading admin consent management..." />;

    const stats = overview?.stats || {
      totalUsers: 0,
      overallConsentCoverage: 0,
      expiringSoonCount: 0,
      revokedCount: 0
    };

    return (
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <Card title="Total Users">
            <p className="text-3xl font-bold text-indigo-300">{stats.totalUsers}</p>
          </Card>
          <Card title="Consent Coverage">
            <p className="text-3xl font-bold text-emerald-300">{stats.overallConsentCoverage}%</p>
          </Card>
          <Card title="Expiring < 30 Days">
            <p className="text-3xl font-bold text-yellow-300">{stats.expiringSoonCount}</p>
          </Card>
          <Card title="Revoked Consents">
            <p className="text-3xl font-bold text-rose-300">{stats.revokedCount}</p>
          </Card>
        </div>

        <Card title={<span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white"><BellRing className="h-4 w-4" /></span>Send Consent Request</span>}>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={sendConsentRequest}>
            <select
              className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
              value={requestForm.purpose}
              onChange={(e) => setRequestForm((prev) => ({ ...prev, purpose: e.target.value }))}
            >
              {PURPOSES.map((purpose) => (
                <option key={purpose} value={purpose}>
                  {purpose}
                </option>
              ))}
            </select>

            <input
              type="date"
              className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
              value={requestForm.expiresAt}
              onChange={(e) => setRequestForm((prev) => ({ ...prev, expiresAt: e.target.value }))}
              required
            />

            <input
              className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2 md:col-span-2"
              placeholder="Description"
              value={requestForm.description}
              onChange={(e) => setRequestForm((prev) => ({ ...prev, description: e.target.value }))}
              required
            />

            <div className="flex flex-wrap gap-3 md:col-span-2">
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="radio"
                  name="targetScope"
                  checked={requestForm.targetScope === 'all'}
                  onChange={() => setRequestForm((prev) => ({ ...prev, targetScope: 'all' }))}
                />
                Send to All Users
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="radio"
                  name="targetScope"
                  checked={requestForm.targetScope === 'specific'}
                  onChange={() => setRequestForm((prev) => ({ ...prev, targetScope: 'specific' }))}
                />
                Specific User
              </label>
            </div>

            {requestForm.targetScope === 'specific' && (
              <input
                type="email"
                className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2 md:col-span-2"
                placeholder="User email"
                value={requestForm.email}
                onChange={(e) => setRequestForm((prev) => ({ ...prev, email: e.target.value }))}
                required
              />
            )}

            <button className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium md:col-span-2">
              Send Consent Request
            </button>
          </form>
        </Card>

        <Card title={<span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#1d4ed8,#3b82f6)] text-white"><ChartPie className="h-4 w-4" /></span>Consent Records</span>}>
          <div className="mb-4 grid gap-3 md:grid-cols-5">
            <div className="rounded-xl border border-ds-border bg-ds-secondary p-3">
              <p className="text-xs text-slate-400">Total Consents</p>
              <p className="text-2xl font-semibold text-slate-100">{summary.total}</p>
            </div>
            <div className="rounded-xl border border-ds-border bg-ds-secondary p-3">
              <p className="text-xs text-slate-400">Active</p>
              <p className="text-2xl font-semibold text-emerald-300">{summary.active}</p>
            </div>
            <div className="rounded-xl border border-ds-border bg-ds-secondary p-3">
              <p className="text-xs text-slate-400">Revoked</p>
              <p className="text-2xl font-semibold text-rose-300">{summary.revoked}</p>
            </div>
            <div className="rounded-xl border border-ds-border bg-ds-secondary p-3">
              <p className="text-xs text-slate-400">Expired</p>
              <p className="text-2xl font-semibold text-yellow-300">{summary.expired}</p>
            </div>
            <div className="rounded-xl border border-ds-border bg-ds-secondary p-3">
              <p className="text-xs text-slate-400">Pending</p>
              <p className="text-2xl font-semibold text-slate-300">{summary.pending}</p>
            </div>
          </div>

          <div className="mb-4 grid gap-2 md:grid-cols-4">
            <select
              className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2 text-sm"
              value={purposeFilter}
              onChange={(e) => {
                setPurposeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Purposes</option>
              {PURPOSES.map((purpose) => (
                <option key={purpose} value={purpose}>
                  {purpose}
                </option>
              ))}
            </select>

            <select
              className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2 text-sm"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="active">active</option>
              <option value="revoked">revoked</option>
              <option value="expired">expired</option>
              <option value="pending">pending</option>
            </select>

            <input
              className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2 text-sm"
              placeholder="Search user name"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />

            <button
              className="rounded-lg bg-slate-700 px-3 py-2 text-sm"
              onClick={() => {
                setPurposeFilter('all');
                setStatusFilter('all');
                setSearch('');
                setPage(1);
              }}
            >
              Clear Filters
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-ds-border bg-ds-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-ds-border text-slate-400">
                  <th className="p-2">
                    <button className="text-left" onClick={() => setSort('userName')}>User Name</button>
                  </th>
                  <th className="p-2">
                    <button className="text-left" onClick={() => setSort('purpose')}>Purpose</button>
                  </th>
                  <th className="p-2">
                    <button className="text-left" onClick={() => setSort('status')}>Status</button>
                  </th>
                  <th className="p-2">
                    <button className="text-left" onClick={() => setSort('grantedDate')}>Granted Date</button>
                  </th>
                  <th className="p-2">
                    <button className="text-left" onClick={() => setSort('expiryDate')}>Expiry Date</button>
                  </th>
                  <th className="p-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRows.map((row) => (
                  <tr key={row._id} className="border-b border-ds-border/60">
                    <td className="p-2">{row.user?.fullName || 'Unknown User'}</td>
                    <td className="p-2">{row.purpose}</td>
                    <td className="p-2 capitalize">
                      <span className={`${statusClass[row.status] || 'ds-badge ds-badge-muted'}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="p-2">{row.grantedAt ? dayjs(row.grantedAt).format('DD MMM YYYY') : '—'}</td>
                    <td className="p-2">{row.expiresAt ? dayjs(row.expiresAt).format('DD MMM YYYY') : '—'}</td>
                    <td className="p-2">
                      {(row.status === 'revoked' || row.status === 'expired') && (
                        <button
                          className="rounded bg-indigo-500 px-2 py-1 text-xs"
                          onClick={() => rerequestConsent(row)}
                        >
                          Re-request
                        </button>
                      )}
                      {row.status === 'pending' && (
                        <button
                          className="rounded bg-slate-500 px-2 py-1 text-xs"
                          onClick={() => remindConsent(row)}
                        >
                          Remind
                        </button>
                      )}
                      {row.status === 'active' && <span className="text-slate-500">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 flex items-center justify-between text-sm text-slate-300">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="space-x-2">
                <button
                  className="rounded bg-slate-700 px-3 py-1 disabled:opacity-50"
                  disabled={safePage <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  Previous
                </button>
                <button
                  className="rounded bg-slate-700 px-3 py-1 disabled:opacity-50"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <Card title={<span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white"><ShieldCheck className="h-4 w-4" /></span>Consent Management</span>}>
      {loading ? (
        <LoadingState />
      ) : consents.length === 0 ? (
        <EmptyState title="No consent requests yet" description="Consent requests sent by admins will appear here." />
      ) : (
        <div className="space-y-2">
          {consents.map((consent) => (
            <div key={consent._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ds-border p-4 hover:bg-ds-cardHover/40">
              <div>
                <p className="font-medium">{consent.displayName || formatPurpose(consent.purpose)}</p>
                {consent.description ? <p className="text-sm text-slate-300">{consent.description}</p> : null}
                <p className="text-sm text-slate-400">
                  Expires: {dayjs(consent.expiresAt).format('DD MMM YYYY')}
                  {consent.expiringSoon ? ' • Expiring < 30 days' : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`${statusClass[consent.status]}`}>{consent.status}</span>
                {(consent.status === 'pending' || consent.status === 'revoked') && (
                  <button onClick={() => grant(consent._id)} className="rounded-lg bg-[linear-gradient(135deg,#059669,#10b981)] px-3 py-1 text-sm">Grant</button>
                )}
                {consent.status === 'active' && (
                  <button onClick={() => revoke(consent._id)} className="rounded-lg bg-[linear-gradient(135deg,#dc2626,#ef4444)] px-3 py-1 text-sm">Revoke</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
