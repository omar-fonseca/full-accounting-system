let session = null;
let timer;
const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener());

export function clearSession(expectedToken) {
  if (expectedToken && session?.token !== expectedToken) return;
  clearTimeout(timer);
  session = null;
  emit();
}
export function setSession({ token, user, expiresIn }) {
  if (typeof token !== 'string' || !token || !user?.id || !user?.station_id ||
      !['Administrador', 'Colaborador'].includes(user.role) ||
      !Number.isFinite(expiresIn) || expiresIn <= 0 || expiresIn > 900) throw new Error('Respuesta de sesión inválida.');
  clearTimeout(timer);
  session = Object.freeze({ token, user: Object.freeze({ ...user }), expiresAt: Date.now() + expiresIn * 1000 });
  timer = setTimeout(() => clearSession(token), expiresIn * 1000);
  emit();
}
export function updateSessionUser(user, expectedToken) {
  if (session?.token !== expectedToken) return;
  if (!user?.id || !user.station_id || !['Administrador', 'Colaborador'].includes(user.role)) {
    clearSession(expectedToken);
    throw new Error('Identidad inválida.');
  }
  session = Object.freeze({ ...session, user: Object.freeze({ ...user }) });
  emit();
}
export function getAccessToken() {
  if (session && session.expiresAt <= Date.now()) clearSession(session.token);
  return session?.token || null;
}
export const getSession = () => session;
export const subscribeSession = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
