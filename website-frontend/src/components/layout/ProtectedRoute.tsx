import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { PageLoadingState } from '../feedback/FeedbackStates';

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'bootstrapping') {
    return <PageLoadingState />;
  }

  if (status === 'unauthenticated' || status === 'expired') {
    // Preserve the intended destination in the location state
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Only role 'admin' can be authenticated based on our AuthProvider rules,
  // so we can safely render the protected routes.
  return <Outlet />;
}
