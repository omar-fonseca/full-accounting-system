import { useState } from 'react';
import { useAuth } from '../../contexts/authContext';
export default function SessionControls() {
  const { user, logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const signOut = async () => {
    setPending(true); setError('');
    try { await logout(); }
    catch { setError('No se pudo cerrar la sesión en el servidor. Reintenta.'); }
    finally { setPending(false); }
  };
  return <section aria-label="Sesión">
    <p>{user.nombre} · {user.role} · Estación {user.station_id}</p>
    <button onClick={signOut} disabled={pending}>{pending ? 'Cerrando…' : 'Cerrar sesión'}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
