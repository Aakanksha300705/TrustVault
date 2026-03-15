import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ReactFlow, Controls, Background, MarkerType } from '@xyflow/react';
import dagre from 'dagre';
import '@xyflow/react/dist/style.css';
import { toast } from 'react-toastify';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../auth/AuthContext';

const NODE_WIDTH = 210;
const NODE_HEIGHT = 72;

const toTitle = (value = '') =>
  String(value)
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .trim();

const nodeColors = (node, isUserScoped) => {
  if (node.userNode) {
    return {
      border: '1px solid #2563eb',
      background: 'linear-gradient(135deg, #1e3a5f, #1d4ed8)'
    };
  }

  if (!isUserScoped) {
    return {
      border: '1px solid #2563eb',
      background: 'linear-gradient(135deg, #1e3a5f, #1d4ed8)'
    };
  }

  if (String(node.label).toLowerCase().includes('third party')) {
    return {
      border: '1px solid #b91c1c',
      background: 'linear-gradient(135deg, #7f1d1d, #dc2626)'
    };
  }

  if (node.riskLevel === 'high') {
    return {
      border: '1px solid #ef4444',
      background: 'linear-gradient(135deg, #7f1d1d, #dc2626)'
    };
  }

  if (node.riskLevel === 'medium') {
    return {
      border: '1px solid #f59e0b',
      background: 'linear-gradient(145deg, rgba(120,53,15,0.95), rgba(146,64,14,0.95))'
    };
  }

  return {
    border: '1px solid #2563eb',
    background: 'linear-gradient(135deg, #1e3a5f, #1d4ed8)'
  };
};

const getLayoutedGraph = (rawNodes = [], rawEdges = []) => {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: 'LR', ranksep: 180, nodesep: 90 });

  rawNodes.forEach((node) => {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });

  rawEdges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });

  dagre.layout(graph);

  const layoutedNodes = rawNodes.map((node) => {
    const positioned = graph.node(node.id);
    return {
      ...node,
      position: {
        x: positioned.x - NODE_WIDTH / 2,
        y: positioned.y - NODE_HEIGHT / 2
      }
    };
  });

  const youNode = layoutedNodes.find((item) => item.id === 'you');
  if (youNode) {
    const minX = Math.min(...layoutedNodes.map((item) => item.position.x));
    const minY = Math.min(...layoutedNodes.map((item) => item.position.y));
    youNode.position = { x: minX - 160, y: minY - 30 };
  }

  return { nodes: layoutedNodes, edges: rawEdges };
};

export const DataFlowPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [flow, setFlow] = useState(null);
  const [profile, setProfile] = useState(null);
  const [consents, setConsents] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [rfInstance, setRfInstance] = useState(null);

  const canEdit = ['admin', 'data_officer'].includes(user?.role);
  const isEndUser = user?.role === 'end_user';
  const isUserScoped = Boolean(flow?.userScoped && isEndUser);

  const loadFlow = async (withLoader = false) => {
    if (withLoader) setLoading(true);
    try {
      if (isEndUser) {
        const [flowRes, profileRes, consentsRes] = await Promise.all([
          api.get('/dataflow/personalized'),
          api.get('/users/profile'),
          api.get('/consents')
        ]);
        setFlow(flowRes.data);
        setProfile(profileRes.data);
        setConsents(consentsRes.data || []);
      } else {
        const { data } = await api.get('/data-flow');
        setFlow(data);
      }
      setSelectedNode(null);
    } finally {
      if (withLoader) setLoading(false);
    }
  };

  useEffect(() => {
    loadFlow(true);
  }, [isEndUser]);

  const regenerateFlow = async () => {
    if (!canEdit) return;
    try {
      setSyncing(true);
      const { data } = await api.post('/data-flow/sync');
      setFlow(data);
      toast.success('Data flow regenerated from inventory');
    } catch {
      toast.error('Unable to regenerate map');
    } finally {
      setSyncing(false);
    }
  };

  const sourceNodes = flow?.nodes || [];
  const sourceEdges = flow?.edges || [];

  const { nodes, edges, nodeById } = useMemo(() => {
    const lookup = {};
    sourceNodes.forEach((node) => {
      lookup[node.nodeId] = node;
    });

    const rfNodes = sourceNodes.map((node) => {
      const colors = nodeColors(node, isUserScoped);
      const title = node.userNode
        ? `👤 You\n${flow?.userProfile?.fullName || profile?.fullName || ''}\n${flow?.userProfile?.employeeId || profile?.employeeId || ''}`
        : `${node.label}\n${node.department || ''}`;

      return {
        id: node.nodeId,
        position: { x: 0, y: 0 },
        sourcePosition: 'right',
        targetPosition: 'left',
        data: {
          label: (
            <div className="text-center">
              <p className="text-[13px] font-semibold text-white whitespace-pre-line">{title}</p>
            </div>
          )
        },
        style: {
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
          borderRadius: 10,
          border: colors.border,
          background: colors.background,
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '0 8px',
          boxShadow: '0 4px 12px rgba(37,99,235,0.2)'
        }
      };
    });

    const rfEdges = sourceEdges.map((edge, index) => {
      const highRisk = /⚠️|high_risk|high risk/i.test(edge.dataType) || edge.target === 'sys-third-party-ads';
      return {
        id: edge.edgeId || `edge-${index}`,
        source: edge.source,
        target: edge.target,
        label: edge.dataType,
        type: 'smoothstep',
        animated: highRisk,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: highRisk ? '#ef4444' : '#2563eb'
        },
        style: {
          stroke: highRisk ? '#ef4444' : '#2563eb',
          strokeWidth: 2,
          strokeDasharray: highRisk ? '7 5' : '0'
        },
        labelStyle: {
          fill: highRisk ? '#fecaca' : '#c4b5fd',
          fontSize: 11
        },
        labelBgStyle: {
          fill: '#020617',
          fillOpacity: 0.84
        }
      };
    });

    const layouted = getLayoutedGraph(rfNodes, rfEdges);
    return { ...layouted, nodeById: lookup };
  }, [sourceNodes, sourceEdges, isUserScoped, flow?.userProfile, profile]);

  if (loading) return <LoadingState label="Loading data flow map..." />;

  return (
    <div className="space-y-4">
      <Card
        title="Interactive Data Flow"
        action={
          <div className="space-x-2">
            <button
              onClick={() => rfInstance?.fitView({ padding: 0.2, duration: 250 })}
              className="rounded-lg bg-slate-700 px-3 py-1 text-sm"
            >
              Reset Layout
            </button>
            {canEdit ? (
              <>
                <button onClick={() => loadFlow(false)} className="rounded-lg bg-slate-700 px-3 py-1 text-sm">
                  Refresh
                </button>
                <button
                  onClick={regenerateFlow}
                  disabled={syncing}
                  className="rounded-lg bg-indigo-500 px-3 py-1 text-sm disabled:opacity-70"
                >
                  {syncing ? 'Regenerating...' : 'Regenerate'}
                </button>
              </>
            ) : null}
          </div>
        }
      >
        {isUserScoped ? (
          <>
            <div className={`mb-3 rounded-lg border px-3 py-2 text-sm ${flow?.riskBanner?.type === 'high' ? 'border-red-500/50 bg-red-500/10 text-red-200' : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>{flow?.riskBanner?.message}</p>
                <button onClick={() => navigate('/consents')} className="rounded bg-slate-800 px-3 py-1 text-xs text-slate-100">
                  Review Consents
                </button>
              </div>
            </div>

            <div className="mb-3 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-2 text-sm text-indigo-200">
              👁️ View Only
            </div>
          </>
        ) : (
          <p className="mb-3 text-sm text-slate-400">
            Simplified department-level map. Red dashed flows are high-risk data sharing.
          </p>
        )}

        <div className="h-[560px] rounded-lg border border-ds-border bg-[#080d1a]" style={{ backgroundImage: 'radial-gradient(circle, #1e2d45 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            onInit={setRfInstance}
            onNodeClick={(_, node) => {
              if (!isUserScoped) return;
              const raw = nodeById[node.id];
              if (!raw || raw.userNode) return;
              setSelectedNode(raw);
            }}
          >
            <Controls className="!bg-ds-secondary/90" />
            <Background color="#1e2d45" gap={24} size={1} />
          </ReactFlow>
        </div>

        {isUserScoped && selectedNode ? (
          <div className="mt-3 rounded-lg border border-ds-border bg-slate-900 p-3 text-sm">
            <p className="font-semibold text-slate-100">{selectedNode.label}</p>
            <p className="text-xs text-slate-400">Your data stored here:</p>

            <div className="mt-2 space-y-1 text-xs text-slate-300">
              {(selectedNode.fieldValues || []).map((item) => (
                <p key={item.field}>
                  {item.field}: {item.value}
                </p>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded bg-slate-700 px-2 py-1">Classification: {selectedNode.classification || '—'}</span>
              <span className="rounded bg-slate-700 px-2 py-1">Encrypted: {selectedNode.encrypted ? 'Yes' : 'No'}</span>
              <span className="rounded bg-slate-700 px-2 py-1">Consent: {toTitle(selectedNode.consentStatus || 'inactive')}</span>
              <span className="rounded bg-slate-700 px-2 py-1">Risk Score: {selectedNode.riskScore ?? '—'}</span>
            </div>
          </div>
        ) : null}

        {isUserScoped ? (
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-300">
            <span className="rounded bg-green-500/20 px-2 py-1 text-green-300">🟢 Safe</span>
            <span className="rounded bg-amber-500/20 px-2 py-1 text-amber-300">🟡 Medium Risk</span>
            <span className="rounded bg-red-500/20 px-2 py-1 text-red-300">🔴 High Risk</span>
            <span className="rounded bg-red-700/30 px-2 py-1 text-red-200">⚠️ Third Party</span>
          </div>
        ) : null}
      </Card>
    </div>
  );
};
