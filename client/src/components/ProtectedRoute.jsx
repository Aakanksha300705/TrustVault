import { Navigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';

export const ProtectedRoute = ({ roles, redirectTo = '/', children }) => {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;
  if (roles && roles.length && !roles.includes(user.role)) return <Navigate to={redirectTo} replace />;

  return children;
};
