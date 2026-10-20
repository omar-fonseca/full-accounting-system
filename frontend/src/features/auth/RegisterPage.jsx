import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/apiClient';
import { useAuth } from '../../contexts/authContext';
import { ROLES } from './roles';
import '../../styles/pages/LoginRegister.css';

export default function RegisterPage() {
  const { user } = useAuth();
  const empty = { nombre: '', email: '', contraseña: '', role: ROLES.COLLABORATOR };
  const [form, setForm] = useState(empty);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError(''); setMessage('');
    try {
      const { data } = await api.post('/auth/register', form);
      setMessage(`Usuario ${data.user.nombre} creado.`); setForm(empty);
    } catch (failure) { setError(failure.response?.data?.message || 'No fue posible crear el usuario.'); }
    finally { setPending(false); }
  };
  return <main className="loginregister"><section className="iam-form">
    <h1>Crear usuario</h1><p>Estación: {user.station_id}</p>
    <form onSubmit={submit}>
      <label>Nombre<input name="nombre" required maxLength={100} autoComplete="name" value={form.nombre} onChange={change} /></label>
      <label>Correo electrónico<input name="email" type="email" required maxLength={254} autoComplete="off" value={form.email} onChange={change} /></label>
      <label>Contraseña inicial<input name="contraseña" type="password" required minLength={12} autoComplete="new-password" value={form.contraseña} onChange={change} /></label>
      <p>Usa al menos 12 caracteres y como máximo 72 bytes.</p>
      <label>Rol<select name="role" value={form.role} onChange={change}><option>{ROLES.COLLABORATOR}</option><option>{ROLES.ADMIN}</option></select></label>
      {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
      <button className="loginregister-button" disabled={pending}>{pending ? 'Creando…' : 'Crear usuario'}</button>
    </form><Link to="/admin-dashboard">Volver al dashboard</Link>
  </section></main>;
}
