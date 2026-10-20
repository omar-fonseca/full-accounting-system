import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/authContext';
import { dashboardFor } from './roles';
export default function UnauthorizedPage() {
  const { user } = useAuth();
  return <main><h1>Acceso no autorizado</h1><p>Tu rol no tiene permiso para esta página.</p>
    <Link to={user ? dashboardFor(user.role) : '/login'}>{user ? 'Ir a mi dashboard' : 'Iniciar sesión'}</Link>
  </main>;
}
