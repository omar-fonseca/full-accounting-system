import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/authContext';

export default function ProtectedRoute({ roles }) {
  const { user, token, refresh } = useAuth();
  const { pathname } = useLocation();
  const [check, setCheck] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    refresh(controller.signal).then(() => {
      if (!controller.signal.aborted) setCheck({ token, pathname, ok: true });
    }).catch(() => {
      if (!controller.signal.aborted) setCheck({ token, pathname, ok: false });
    });
    return () => controller.abort();
  }, [token, pathname, refresh, retry]);
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/unauthorized" replace />;
  if (check?.token !== token || check?.pathname !== pathname) return <p role="status">Verificando sesión…</p>;
  if (!check.ok) return <section role="alert">No fue posible verificar la sesión. <button onClick={() => { setCheck(null); setRetry((value) => value + 1); }}>Reintentar</button></section>;
  return <Outlet />;
}
ProtectedRoute.propTypes = { roles: PropTypes.arrayOf(PropTypes.string).isRequired };
