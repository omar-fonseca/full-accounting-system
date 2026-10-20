import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/authContext';
import '../../styles/pages/LoginRegister.css';

export default function LoginRegisterPage() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', contraseña: '' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  // Enlaces legacy de registro apuntan ahora al alta privada.
  if (params.get('mode') === 'register') return <Navigate to="/register" replace />;
  const submit = async (event) => {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError('');
    try { await login(form); }
    catch (failure) { setError(failure.response?.data?.message || 'No fue posible iniciar sesión. Inténtalo de nuevo.'); }
    finally { setPending(false); }
  };
  return <main className="loginregister">
    <section className="iam-form" aria-labelledby="login-title">
      <h1 id="login-title">Iniciar sesión</h1>
      <form onSubmit={submit}>
        <label>Correo electrónico<input type="email" autoComplete="username" required maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
        <label>Contraseña<input type="password" autoComplete="current-password" required value={form.contraseña} onChange={(event) => setForm({ ...form, contraseña: event.target.value })} /></label>
        {error && <p role="alert">{error}</p>}
        <button className="loginregister-button" disabled={pending}>{pending ? 'Ingresando…' : 'Iniciar sesión'}</button>
      </form>
      <p>Para obtener acceso, contacta al administrador de tu estación.</p>
      <Link to="/">Volver al inicio</Link>
    </section>
  </main>;
}
