import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../auth/AuthContext';

export const DataDiscoveryPage = () => {
  const { user } = useAuth();
  const [inventories, setInventories] = useState([]);
  const [rollbackMap, setRollbackMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('schema');
  const [uploadFile, setUploadFile] = useState(null);
  const [form, setForm] = useState({ datasetName: '', ownerDepartment: '', schemaText: '' });

  const load = async () => {
    setLoading(true);
    try {
      const [{ data }, rollbackRes] = await Promise.all([
        api.get('/data-discovery'),
        user?.role === 'admin' ? api.get('/rollback') : Promise.resolve({ data: [] })
      ]);

      setInventories(data);

      const mapped = {};
      rollbackRes.data.forEach((row) => {
        if (row.actionType === 'inventory' && row.originalInventoryId) {
          mapped[row.originalInventoryId] = row;
        }
      });
      setRollbackMap(mapped);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.role]);

  const rollbackRemainingText = (expiresAt) => {
    const diffHours = dayjs(expiresAt).diff(dayjs(), 'hour', true);
    if (diffHours <= 0) return 'Rollback window expired';
    if (diffHours >= 24) return `Rollback available: ${Math.floor(diffHours / 24)} days remaining`;
    return `Rollback available: ${Math.floor(diffHours)}hrs remaining`;
  };

  const rollbackInventory = async (snapshot) => {
    const reason = window.prompt('Reason for rollback:');
    if (!reason || !reason.trim()) {
      toast.error('Rollback reason is required');
      return;
    }

    try {
      await api.post(`/rollback/${snapshot._id}`, { rollbackReason: reason.trim() });
      toast.success('Inventory rollback successful');
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Inventory rollback failed');
    }
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    try {
      if (mode === 'schema') {
        await api.post('/data-discovery', { ...form, sourceType: 'schema' });
      } else {
        if (!uploadFile) {
          toast.error('Please select a CSV or JSON file');
          return;
        }
        const payload = new FormData();
        payload.append('datasetName', form.datasetName);
        payload.append('ownerDepartment', form.ownerDepartment);
        payload.append('sourceType', mode);
        payload.append('file', uploadFile);
        await api.post('/data-discovery', payload, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      toast.success('Inventory generated');
      setUploadFile(null);
      setForm({ datasetName: '', ownerDepartment: '', schemaText: '' });
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to classify schema');
    }
  };

  const getBadgeStyle = (classification) => {
    switch (classification) {
      case 'sensitive': return 'bg-red-500/20 text-red-400';
      case 'pii': return 'bg-orange-500/20 text-orange-400';
      case 'financial': return 'bg-yellow-500/20 text-yellow-400';
      default: return 'bg-green-500/20 text-green-400';
    }
  };

  const getColumnStyle = (classification) => {
    switch (classification) {
      case 'sensitive': return 'bg-red-900/40 text-red-300';
      case 'pii': return 'bg-orange-900/40 text-orange-300';
      case 'financial': return 'bg-yellow-900/40 text-yellow-300';
      default: return 'bg-slate-700 text-slate-300';
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="AI Data Discovery">
        <form className="space-y-3" onSubmit={onSubmit}>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('schema')}
              className={`rounded-lg px-3 py-1 text-sm ${mode === 'schema' ? 'bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white' : 'bg-slate-700 text-slate-200'}`}
            >
              Paste Schema
            </button>
            <button
              type="button"
              onClick={() => setMode('csv')}
              className={`rounded-lg px-3 py-1 text-sm ${mode === 'csv' ? 'bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white' : 'bg-slate-700 text-slate-200'}`}
            >
              Upload CSV/JSON
            </button>
          </div>
          <input
            className="w-full rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            placeholder="Dataset Name e.g. Employee Records"
            value={form.datasetName}
            onChange={(e) => setForm((prev) => ({ ...prev, datasetName: e.target.value }))}
            required
          />
          <input
            className="w-full rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            placeholder="Owner Department e.g. HR, Finance"
            value={form.ownerDepartment}
            onChange={(e) => setForm((prev) => ({ ...prev, ownerDepartment: e.target.value }))}
            required
          />
          {mode === 'schema' ? (
            <textarea
              className="h-32 w-full rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
              placeholder="Paste schema as JSON or comma-separated columns e.g. name, email, aadhaar, salary"
              value={form.schemaText}
              onChange={(e) => setForm((prev) => ({ ...prev, schemaText: e.target.value }))}
              required
            />
          ) : (
            <input
              type="file"
              accept=".csv,.json,application/json,text/csv"
              className="w-full rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              required
            />
          )}
          <button className="rounded-lg bg-[linear-gradient(135deg,#2563eb,#60a5fa)] px-4 py-2 text-sm font-medium text-white shadow-[0_4px_12px_rgba(37,99,235,0.3)]">
            Classify + Save
          </button>
        </form>
      </Card>

      <Card title="Data Inventory">
        {loading ? (
          <LoadingState />
        ) : inventories.length === 0 ? (
          <EmptyState title="No inventory yet" description="Classify a schema to generate your first entry." />
        ) : (
          <div className="space-y-3">
            {inventories.map((item) => (
              <div key={item._id} className="rounded-xl border border-ds-border bg-ds-secondary/40 p-3 space-y-2">
                {(() => {
                  const snapshot = rollbackMap[item._id];
                  const isAvailable =
                    snapshot?.status === 'available' && snapshot?.expiresAt && dayjs(snapshot.expiresAt).isAfter(dayjs());

                  return (
                    <>
                      {snapshot ? (
                        <div className="flex items-center justify-between text-xs">
                          <span className={isAvailable ? 'text-amber-300' : 'text-slate-400'}>
                            ⏱️ {rollbackRemainingText(snapshot.expiresAt)}
                          </span>
                          {isAvailable && user?.role === 'admin' ? (
                            <button
                              className="rounded bg-indigo-500/20 px-2 py-1 text-indigo-300"
                              onClick={() => rollbackInventory(snapshot)}
                            >
                              ↩️ Rollback Upload
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  );
                })()}

                {/* Dataset Header */}
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-white">{item.datasetName}</p>
                  <span className={`text-xs px-2 py-1 rounded-full font-medium ${getBadgeStyle(item.overallClassification)}`}>
                    {item.overallClassification?.toUpperCase()}
                  </span>
                </div>

                {/* Department */}
                <p className="text-xs text-slate-400">📁 {item.ownerDepartment}</p>

                {/* Individual Column Classifications */}
                {item.columns && item.columns.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {item.columns.map((col, index) => (
                      <span
                        key={index}
                        className={`text-xs px-2 py-1 rounded-md ${getColumnStyle(col.classification)}`}
                      >
                        {col.name} • {col.classification}
                      </span>
                    ))}
                  </div>
                )}

              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};