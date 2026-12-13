import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PageSkeleton } from './Skeleton';

export function ProtectedRoute({ children, roles, businessType }) {
  const { isAuthenticated, loading, user, businessType: currentBizType } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div style={{ padding: '40px 24px', maxWidth: 1100, margin: '0 auto' }}>
        <PageSkeleton />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (businessType && currentBizType !== businessType) {
    return (
      <Navigate
        to={currentBizType === 'supplier' ? '/supplier' : '/dashboard'}
        replace
      />
    );
  }

  if (roles && !roles.includes(user?.role)) {
    return (
      <Navigate
        to={currentBizType === 'supplier' ? '/supplier' : '/dashboard'}
        replace
      />
    );
  }

  return children;
}
