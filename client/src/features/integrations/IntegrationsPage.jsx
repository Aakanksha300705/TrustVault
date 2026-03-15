import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { Activity, KeyRound, RefreshCw, RotateCw, ShieldX } from 'lucide-react';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';

const AVAILABLE_SCOPES = ['basic:read', 'consents:read', 'rights:write', 'activity:read'];

const toLocal = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString();
};

export const IntegrationsPage = () => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [keys, setKeys] = useState([]);
  const [events, setEvents] = useState([]);
  const [revealedApiKey, setRevealedApiKey] = useState('');
  const [activeActionId, setActiveActionId] = useState('');
  const [form, setForm] = useState({
    name: '',
    websiteUrl: '',
    expiresAt: '',
    scopes: ['basic:read']
  });

  const activeKeysCount = useMemo(() => keys.filter((item) => item.isActive).length, [keys]);

  const load = async () => {
    setLoading(true);
    try {
      const [keysRes, eventsRes] = await Promise.all([
        api.get('/integrations/keys'),
        api.get('/integrations/ingest/events', { params: { limit: 20 } })
      ]);
      setKeys(keysRes.data || []);
      setEvents(eventsRes.data || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load integrations data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleScope = (scope) => {
    setForm((prev) => {
      const exists = prev.scopes.includes(scope);
      const scopes = exists ? prev.scopes.filter((item) => item !== scope) : [...prev.scopes, scope];
      return { ...prev, scopes: scopes.length ? scopes : ['basic:read'] };
    });
  };

  const createKey = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Integration name is required');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        websiteUrl: form.websiteUrl.trim(),
        scopes: form.scopes,
        expiresAt: form.expiresAt || null
      };

      const { data } = await api.post('/integrations/keys', payload);
      setRevealedApiKey(data.apiKey || '');
      toast.success('API key generated successfully');
      setForm({ name: '', websiteUrl: '', expiresAt: '', scopes: ['basic:read'] });
      await load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create API key');
    } finally {
      setSubmitting(false);
    }
  };

  const revokeKey = async (id) => {
    setActiveActionId(`revoke-${id}`);
    try {
      await api.post(`/integrations/keys/${id}/revoke`);
      toast.success('Key revoked');
      await load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to revoke key');
    } finally {
      setActiveActionId('');
    }
  };

  const rotateKey = async (id) => {
    setActiveActionId(`rotate-${id}`);
    try {
      const { data } = await api.post(`/integrations/keys/${id}/rotate`);
      setRevealedApiKey(data.apiKey || '');
      toast.success('Key rotated. Save the new key now.');
      await load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to rotate key');
    } finally {
      setActiveActionId('');
    }
  };

  if (loading) return <LoadingState label="Loading partner integrations..." />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Partner Integrations">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-3xl font-bold text-indigo-300">{keys.length}</p>
              <p className="mt-1 text-xs text-slate-400">Total integration keys</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white">
              <KeyRound className="h-5 w-5" />
            </span>
          </div>
        </Card>
        <Card title="Active Keys">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-3xl font-bold text-emerald-300">{activeKeysCount}</p>
              <p className="mt-1 text-xs text-slate-400">Usable for inbound partner traffic</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#059669,#10b981)] text-white">
              <Activity className="h-5 w-5" />
            </span>
          </div>
        </Card>
        <Card title="Recent Ingest Events">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-3xl font-bold text-sky-300">{events.length}</p>
              <p className="mt-1 text-xs text-slate-400">Latest external partner events</p>
            </div>
            <button className="rounded bg-indigo-500 px-3 py-1 text-xs text-white" onClick={load}>
              Refresh
            </button>
          </div>
        </Card>
      </div>

      <Card title="Generate Integration API Key">
        <form className="grid gap-3 md:grid-cols-2" onSubmit={createKey}>
          <input
            placeholder="Integration Name (e.g., Dummy Demo Website)"
            className="px-3 py-2"
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
          <input
            placeholder="Website URL (optional)"
            className="px-3 py-2"
            value={form.websiteUrl}
            onChange={(e) => setForm((prev) => ({ ...prev, websiteUrl: e.target.value }))}
          />
          <input
            type="datetime-local"
            className="px-3 py-2"
            value={form.expiresAt}
            onChange={(e) => setForm((prev) => ({ ...prev, expiresAt: e.target.value }))}
          />

          <div className="md:col-span-2">
            <p className="mb-2 text-xs text-slate-400">Scopes</p>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_SCOPES.map((scope) => {
                const active = form.scopes.includes(scope);
                return (
                  <button
                    key={scope}
                    type="button"
                    className={`rounded-full border px-3 py-1 text-xs ${active ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200' : 'border-ds-border bg-slate-900 text-slate-400'}`}
                    onClick={() => toggleScope(scope)}
                  >
                    {scope}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2 flex items-center gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded bg-[linear-gradient(135deg,#2563eb,#60a5fa)] px-4 py-2 text-sm text-white disabled:opacity-70"
            >
              {submitting ? 'Generating...' : 'Generate Key'}
            </button>
            <button type="button" className="rounded bg-slate-800 px-4 py-2 text-sm text-slate-100" onClick={load}>
              <span className="inline-flex items-center gap-1"><RefreshCw className="h-4 w-4" />Refresh</span>
            </button>
          </div>
        </form>

        {revealedApiKey ? (
          <div className="mt-4 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3">
            <p className="text-xs font-semibold text-amber-200">Copy this key now (shown only at generation/rotation):</p>
            <p className="mt-2 break-all rounded bg-slate-900 px-3 py-2 text-xs text-amber-100">{revealedApiKey}</p>
          </div>
        ) : null}
      </Card>

      <Card title="Integration Keys">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr>
                <th className="px-2 py-2 text-left">Name</th>
                <th className="px-2 py-2 text-left">Preview</th>
                <th className="px-2 py-2 text-left">Status</th>
                <th className="px-2 py-2 text-left">Last Used</th>
                <th className="px-2 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((item) => (
                <tr key={item.id} className="border-t border-ds-border">
                  <td className="px-2 py-2">
                    <p className="text-slate-100">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.websiteUrl || '—'}</p>
                  </td>
                  <td className="px-2 py-2 text-slate-300">{item.keyPreview}</td>
                  <td className="px-2 py-2">
                    <span className={`rounded-full px-2 py-1 text-xs ${item.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                      {item.isActive ? 'active' : 'revoked'}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-slate-400">{toLocal(item.lastUsedAt)}</td>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="rounded bg-slate-800 px-2 py-1 text-xs text-slate-100 disabled:opacity-60"
                        disabled={!item.isActive || activeActionId === `rotate-${item.id}`}
                        onClick={() => rotateKey(item.id)}
                      >
                        <span className="inline-flex items-center gap-1"><RotateCw className="h-3.5 w-3.5" />Rotate</span>
                      </button>
                      <button
                        className="rounded bg-rose-500/20 px-2 py-1 text-xs text-rose-300 disabled:opacity-60"
                        disabled={!item.isActive || activeActionId === `revoke-${item.id}`}
                        onClick={() => revokeKey(item.id)}
                      >
                        <span className="inline-flex items-center gap-1"><ShieldX className="h-3.5 w-3.5" />Revoke</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Ingested Partner Events">
        <div className="space-y-2">
          {events.length === 0 ? (
            <p className="text-sm text-slate-400">No partner events yet.</p>
          ) : (
            events.map((event) => (
              <div key={event.id} className="rounded-lg border border-ds-border bg-ds-secondary/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-100">{event.eventType}</p>
                    <p className="text-xs text-slate-400">
                      {event.integration?.name || 'Unknown integration'} • {event.ingestMode} • {toLocal(event.createdAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-sky-500/20 px-2 py-1 text-xs text-sky-300">{event.status}</span>
                </div>
                <p className="mt-2 text-xs text-slate-500">Subject: {event.subject?.externalId || event.subject?.email || 'N/A'}</p>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
