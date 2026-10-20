import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/App';
import AuthProvider from '../src/contexts/AuthProvider';
import api from '../src/services/apiClient';
import { clearSession, getAccessToken, getSession, setSession } from '../src/services/sessionStore';

const admin = { id: '1', nombre: 'Admin', email: 'admin@test.com', role: 'Administrador', station_id: 'A' };
const colleague = { ...admin, id: '2', nombre: 'Colaborador', role: 'Colaborador' };
const originalAdapter = api.defaults.adapter;
function session(user) { setSession({ user, token: 'test.token.signature', expiresIn: 900 }); }
function mockApi(user) {
  api.defaults.adapter = vi.fn(async (config) => ({ data: { user }, status: 200, statusText: 'OK', headers: {}, config }));
}
function page(path) {
  return render(<AuthProvider><MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AppRoutes /></MemoryRouter></AuthProvider>);
}
afterEach(() => { api.defaults.adapter = originalAdapter; vi.restoreAllMocks(); vi.useRealTimers(); });

describe('IAM frontend', () => {
  test('visitante ve la landing sin llamadas privadas ni registro público', () => {
    page('/');
    expect(screen.getByRole('heading', { name: /Bienvenido a Accounting.SC/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar con Email' })).not.toBeInTheDocument();
  });
  test('administrador accede al dashboard con URL legacy', async () => {
    session(admin); mockApi(admin); page('/admindashboard');
    await screen.findByRole('heading', { name: 'Dashboard de administrador' });
    expect(screen.getByRole('link', { name: 'Crear usuario' })).toBeInTheDocument();
  });
  test('colaborador no accede al alta privada', async () => {
    session(colleague); mockApi(colleague); page('/register');
    await screen.findByRole('heading', { name: 'Acceso no autorizado' });
    expect(screen.queryByRole('heading', { name: 'Crear usuario' })).not.toBeInTheDocument();
  });
  test('landing y login públicos; registro requiere sesión', async () => {
    page('/register');
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Crear usuario' })).not.toBeInTheDocument();
  });
  test('colaborador no entra al dashboard de administrador ni registra', async () => {
    session(colleague); mockApi(colleague); page('/admin-dashboard');
    expect(await screen.findByRole('heading', { name: 'Acceso no autorizado' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Dashboard de administrador' })).not.toBeInTheDocument();
  });
  test('administrador no entra al dashboard de colaborador', async () => {
    session(admin); mockApi(admin); page('/collaborator-dashboard');
    expect(await screen.findByRole('heading', { name: 'Acceso no autorizado' })).toBeInTheDocument();
  });
  test.each(['/', '/login', '/loginregister?mode=login'])('sesión activa redirige %s a su dashboard', async (path) => {
    session(colleague); mockApi(colleague); page(path);
    expect(await screen.findByRole('heading', { name: 'Dashboard de colaborador' })).toBeInTheDocument();
  });
  test('registro legacy lleva al formulario privado y conserva la sesión del admin', async () => {
    session(admin); mockApi({ ...colleague, nombre: 'Nuevo' });
    api.defaults.adapter = vi.fn(async (config) => ({ data: { user: config.url === '/auth/me' ? admin : colleague }, status: 200, statusText: 'OK', headers: {}, config }));
    page('/loginregister?mode=register');
    await screen.findByRole('heading', { name: 'Crear usuario' });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'new@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña inicial'), { target: { value: 'Una clave nueva 123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    await screen.findByRole('status');
    expect(getSession().user.role).toBe('Administrador');
    expect(getAccessToken()).toBe('test.token.signature');
  });
  test('login real del contexto redirige según DTO y envía solo credenciales', async () => {
    api.defaults.adapter = vi.fn(async (config) => ({ data: config.url === '/auth/login' ? { user: colleague, token: 'abc.def.ghi', expiresIn: 900 } : { user: colleague }, status: 200, statusText: 'OK', headers: {}, config }));
    page('/login');
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: colleague.email } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave de prueba' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await screen.findByRole('heading', { name: 'Dashboard de colaborador' });
    const config = api.defaults.adapter.mock.calls[0][0];
    expect(JSON.parse(config.data)).toEqual({ email: colleague.email, contraseña: 'clave de prueba' });
    expect(config.headers.has('Authorization')).toBe(false);
  });
  test('interceptor inyecta bearer, evita fugas externas y no escribe en storage', async () => {
    session(admin); mockApi(admin);
    await api.get('/auth/me');
    expect(api.defaults.adapter.mock.calls[0][0].headers.get('Authorization')).toBe('Bearer test.token.signature');
    await expect(api.get('https://external.example/steal')).rejects.toThrow('Destino API inválido');
    expect(localStorage.length).toBe(0); expect(sessionStorage.length).toBe(0);
  });
  test('401 limpia sesión y no revela dashboard', async () => {
    session(admin);
    api.defaults.adapter = async (config) => { throw { config, response: { status: 401 } }; };
    page('/admin-dashboard');
    await screen.findByRole('heading', { name: 'Iniciar sesión' });
    expect(getAccessToken()).toBe(null);
  });
  test('401 tardío de token anterior no borra sesión nueva', async () => {
    session(admin);
    let rejectRequest;
    api.defaults.adapter = (config) => new Promise((_resolve, reject) => { rejectRequest = () => reject({ config, response: { status: 401 } }); });
    const pending = api.get('/auth/me').catch(() => {});
    await waitFor(() => expect(rejectRequest).toBeTypeOf('function'));
    setSession({ user: colleague, token: 'new.token.value', expiresIn: 900 });
    rejectRequest(); await pending;
    expect(getAccessToken()).toBe('new.token.value');
  });
  test('expiración borra token en memoria', () => {
    vi.useFakeTimers(); session(admin);
    act(() => vi.advanceTimersByTime(900001));
    expect(getAccessToken()).toBe(null);
  });
  test('rol actualizado del servidor bloquea un dashboard antes de renderizarlo', async () => {
    session(admin); mockApi(colleague); page('/admin-dashboard');
    await screen.findByRole('heading', { name: 'Acceso no autorizado' });
    expect(screen.queryByRole('heading', { name: 'Dashboard de administrador' })).not.toBeInTheDocument();
  });
  test('sin memoria de sesión una recarga exige login', async () => {
    session(admin); clearSession(); page('/admin-dashboard');
    await screen.findByRole('heading', { name: 'Iniciar sesión' });
  });
});
