import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { ProtectedRoute } from '../components/ProtectedRoute';
const AuthPage = lazy(() => import('../features/auth/AuthPage').then((mod) => ({ default: mod.AuthPage })));
const DashboardPage = lazy(() =>
  import('../features/dashboard/DashboardPage').then((mod) => ({ default: mod.DashboardPage }))
);
const DataDiscoveryPage = lazy(() =>
  import('../features/dataDiscovery/DataDiscoveryPage').then((mod) => ({ default: mod.DataDiscoveryPage }))
);
const DataFlowPage = lazy(() =>
  import('../features/dataFlow/DataFlowPage').then((mod) => ({ default: mod.DataFlowPage }))
);
const ConsentPage = lazy(() => import('../features/consent/ConsentPage').then((mod) => ({ default: mod.ConsentPage })));
const RightsRequestPage = lazy(() =>
  import('../features/rights/RightsRequestPage').then((mod) => ({ default: mod.RightsRequestPage }))
);
const BreachRiskPage = lazy(() =>
  import('../features/breachRisk/BreachRiskPage').then((mod) => ({ default: mod.BreachRiskPage }))
);
const AuditLogsPage = lazy(() =>
  import('../features/audit/AuditLogsPage').then((mod) => ({ default: mod.AuditLogsPage }))
);
const RollbackPage = lazy(() =>
  import('../features/rollback/RollbackPage').then((mod) => ({ default: mod.RollbackPage }))
);
const IntegrationsPage = lazy(() =>
  import('../features/integrations/IntegrationsPage').then((mod) => ({ default: mod.IntegrationsPage }))
);
const MyActivityPage = lazy(() =>
  import('../features/activity/MyActivityPage').then((mod) => ({ default: mod.MyActivityPage }))
);
const MyProfilePage = lazy(() =>
  import('../features/profile/MyProfilePage').then((mod) => ({ default: mod.MyProfilePage }))
);

const RouteFallback = () => (
  <div className="rounded-xl border border-ds-border bg-ds-card p-6 text-center text-slate-300">Loading module...</div>
);

export const AppRouter = () => (
  <Suspense fallback={<RouteFallback />}>
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route
          path="profile"
          element={
            <ProtectedRoute roles={['end_user']}>
              <MyProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="my-activity"
          element={
            <ProtectedRoute roles={['end_user']}>
              <MyActivityPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="data-discovery"
          element={
            <ProtectedRoute roles={['admin', 'data_officer']} redirectTo="/dashboard">
              <DataDiscoveryPage />
            </ProtectedRoute>
          }
        />
        <Route path="data-flow" element={<DataFlowPage />} />
        <Route path="consents" element={<ConsentPage />} />
        <Route path="rights-requests" element={<RightsRequestPage />} />
        <Route
          path="breach-risk"
          element={
            <ProtectedRoute roles={['admin', 'data_officer']} redirectTo="/dashboard">
              <BreachRiskPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="audit-logs"
          element={
            <ProtectedRoute roles={['admin', 'data_officer']} redirectTo="/my-activity">
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="rollback"
          element={
            <ProtectedRoute roles={['admin']} redirectTo="/dashboard">
              <RollbackPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="integrations"
          element={
            <ProtectedRoute roles={['admin', 'data_officer']} redirectTo="/dashboard">
              <IntegrationsPage />
            </ProtectedRoute>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Suspense>
);
