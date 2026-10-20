import { useCallback, useMemo, useSyncExternalStore } from 'react';
import PropTypes from 'prop-types';
import api from '../services/apiClient';
import { clearSession, getSession, setSession, subscribeSession, updateSessionUser } from '../services/sessionStore';
import { AuthContext } from './authContext';

export default function AuthProvider({ children }) {
  const session = useSyncExternalStore(subscribeSession, getSession, () => null);
  const login = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    setSession(data);
    return data.user;
  }, []);
  const logout = useCallback(async () => {
    const token = getSession()?.token;
    if (!token) return;
    await api.post('/auth/logout');
    clearSession(token);
  }, []);
  const refresh = useCallback(async (signal) => {
    const token = getSession()?.token;
    if (!token) return null;
    const { data } = await api.get('/auth/me', { signal });
    updateSessionUser(data.user, token);
    return data.user;
  }, []);
  const value = useMemo(() => ({ user: session?.user || null, token: session?.token || null, login, logout, refresh }), [session, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
AuthProvider.propTypes = { children: PropTypes.node.isRequired };
