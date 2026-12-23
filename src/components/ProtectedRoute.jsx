import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { hasModulePermission } from '../constants/platformModules';
import { DEFAULT_NAVIGATION_ITEMS } from './layout/navigation';

function ProtectedRoute({ children, moduleKey }) {
  const location = useLocation();
  const { isAuthenticated, accessToken, user } = useSelector((state) => state.auth);

  if (!isAuthenticated || !accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (moduleKey && !hasModulePermission(user, moduleKey, 'view')) {
    const firstAllowed = DEFAULT_NAVIGATION_ITEMS.find(
      (item) => item.moduleKey !== moduleKey && hasModulePermission(user, item.moduleKey, 'view')
    );
    if (firstAllowed) {
      return <Navigate to={firstAllowed.href} replace />;
    }
    return (
      <div style={{ padding: '3rem', textAlign: 'center' }}>
        <h2>Access Denied</h2>
        <p>You do not have permission to view this module.</p>
      </div>
    );
  }

  return children ? children : <Outlet />;
}

export default ProtectedRoute;
