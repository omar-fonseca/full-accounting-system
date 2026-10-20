import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import HomePage from './features/home/HomePage';
import LoginRegisterPage from './features/auth/LoginRegisterPage';
import RegisterPage from './features/auth/RegisterPage';
import UnauthorizedPage from './features/auth/UnauthorizedPage';
import AdminDashboardPage from './features/dashboard/AdminDashboardPage';
import CollaboratorDashboardPage from './features/dashboard/CollaboratorDashboardPage';
import AuthProvider from './contexts/AuthProvider';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicRoute from './routes/PublicRoute';
import { ROLES } from './features/auth/roles';

function LegacyAuthRoute() {
  const [params] = useSearchParams();
  return <Navigate to={params.get('mode') === 'register' ? '/register' : '/login'} replace />;
}
export function AppRoutes() {
  return <Routes>
    <Route element={<PublicRoute />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginRegisterPage />} />
    </Route>
    <Route path="/loginregister" element={<LegacyAuthRoute />} />
    <Route element={<ProtectedRoute roles={[ROLES.ADMIN]} />}>
      <Route path="/admin-dashboard" element={<AdminDashboardPage />} />
      <Route path="/admindashboard" element={<Navigate to="/admin-dashboard" replace />} />
      <Route path="/register" element={<RegisterPage />} />
    </Route>
    <Route element={<ProtectedRoute roles={[ROLES.COLLABORATOR]} />}>
      <Route path="/collaborator-dashboard" element={<CollaboratorDashboardPage />} />
    </Route>
    <Route path="/unauthorized" element={<UnauthorizedPage />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
export default function App() {
  return <AuthProvider><BrowserRouter><AppRoutes /></BrowserRouter></AuthProvider>;
}
