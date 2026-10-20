import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/authContext';
import { dashboardFor } from '../features/auth/roles';
export default function PublicRoute() {
  const { user } = useAuth();
  return user ? <Navigate to={dashboardFor(user.role)} replace /> : <Outlet />;
}
