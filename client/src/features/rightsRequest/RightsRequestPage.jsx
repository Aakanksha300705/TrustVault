import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import api from '../../lib/api';
import { useAuth } from '../auth/AuthContext';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';

export const RightsRequestPage = () => {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [requests, setRequests] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/rights-requests');
      setRequests(data);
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
      await api.post('/rights-requests', { requestText: text });
      setText('');
      toast.success('Request submitted');
      load();
    } catch {
      toast.error('Failed to submit request');
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await api.patch(`/rights-requests/${id}/status`, { status, resolutionNote: 'Processed by compliance team' });
      toast.success(`Request ${status}`);
      load();
    } catch {
      toast.error('Status update failed');
    }
  };

  const downloadLetter = async (requestId, language) => {
    const key = `${requestId}-${language}`;
    try {
      setDownloadingId(key);
      const response = await api.get(`/rights-requests/${requestId}/legal-letter`, {
        params: { language },
        responseType: 'blob'
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `rights-response-${requestId}-${language}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('PDF downloaded');
    } catch {
      toast.error('Unable to download PDF');
    } finally {
      setDownloadingId('');
    }
  };

  return (
    <div className={`grid gap-4 ${isAdmin ? 'grid-cols-1' : 'lg:grid-cols-2'}`}>
      {!isAdmin && (
        <Card title="Natural Language Rights Portal">
          <form onSubmit={submit} className="space-y-3">
            <textarea
              className="h-36 w-full rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type your rights request in plain English"
            />
            <button className="rounded-lg bg-indigo-500 px-4 py-2 text-sm">Submit Request</button>
          </form>
        </Card>
      )}
      <Card title="Request Tracker">
        {loading ? (
          <LoadingState />
        ) : (
          <div className="space-y-2">
            {requests.map((request) => (
              <div key={request._id} className="rounded-lg border border-ds-border p-3">
                <p className="font-medium">{request.requestType.toUpperCase()} • {request.status}</p>
                <p className="text-sm text-slate-400">{request.requestText}</p>
                <p className="mt-1 text-xs text-indigo-300">Queue: {request.departmentQueue}</p>
                {user.role !== 'end_user' && request.status === 'pending' && (
                  <div className="mt-2 flex gap-2">
                    <button onClick={() => updateStatus(request._id, 'approved')} className="rounded bg-emerald-500 px-2 py-1 text-xs">Approve</button>
                    <button onClick={() => updateStatus(request._id, 'rejected')} className="rounded bg-rose-500 px-2 py-1 text-xs">Reject</button>
                  </div>
                )}
                {['approved', 'rejected'].includes(request.status) && (
                  <button
                    type="button"
                    onClick={() => downloadLetter(request._id, 'en')}
                    disabled={downloadingId === `${request._id}-en`}
                    className="mt-2 inline-block text-sm text-indigo-300 underline disabled:opacity-70"
                  >
                    {downloadingId === `${request._id}-en` ? 'Downloading English PDF...' : 'Download English PDF'}
                  </button>
                )}
                {!isAdmin && ['approved', 'rejected'].includes(request.status) && (
                  <button
                    type="button"
                    onClick={() => downloadLetter(request._id, 'hi')}
                    disabled={downloadingId === `${request._id}-hi`}
                    className="ml-4 mt-2 inline-block text-sm text-indigo-300 underline disabled:opacity-70"
                  >
                    {downloadingId === `${request._id}-hi` ? 'Downloading Hindi PDF...' : 'Download Hindi PDF'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
