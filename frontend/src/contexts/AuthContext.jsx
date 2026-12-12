import { createContext, useContext, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import api, { ACCESS_TOKEN_KEY, ACTIVE_STATION_KEY } from '../services/apiClient';

const AuthContext = createContext(null);

const pickActiveMembership = (memberships, preferredStationId) => (
  memberships.find((membership) => membership.stationId === preferredStationId) || memberships[0] || null
);

export const AuthProvider = ({ children }) => {
  const [account, setAccount] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [activeStationId, setActiveStationId] = useState(() => localStorage.getItem(ACTIVE_STATION_KEY));
  const [token, setToken] = useState(() => localStorage.getItem(ACCESS_TOKEN_KEY));
  const [loading, setLoading] = useState(true);

  const applySession = (userData, membershipList) => {
    const list = Array.isArray(membershipList) ? membershipList : [];
    const active = pickActiveMembership(list, localStorage.getItem(ACTIVE_STATION_KEY));

    if (active) {
      localStorage.setItem(ACTIVE_STATION_KEY, active.stationId);
    } else {
      localStorage.removeItem(ACTIVE_STATION_KEY);
    }

    setAccount(userData || null);
    setMemberships(list);
    setActiveStationId(active?.stationId || null);
    return active;
  };

  const clearSession = () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(ACTIVE_STATION_KEY);
    setToken(null);
    setAccount(null);
    setMemberships([]);
    setActiveStationId(null);
  };

  useEffect(() => {
    const initializeAuth = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get('/auth/me');
        applySession(response.data?.data?.user, response.data?.data?.memberships);
      } catch {
        clearSession();
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, [token]);

  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    const accessToken = response.data?.data?.accessToken;

    if (!accessToken) {
      throw new Error('No se recibió token de acceso');
    }

    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    const active = applySession(response.data?.data?.user, response.data?.data?.memberships);
    setToken(accessToken);
    return { ...response.data, activeMembership: active };
  };

  const selectStation = (stationId) => {
    if (!memberships.some((membership) => membership.stationId === stationId)) return;
    localStorage.setItem(ACTIVE_STATION_KEY, stationId);
    setActiveStationId(stationId);
  };

  const logout = async () => {
    try {
      if (token) {
        await api.post('/auth/logout', {});
      }
    } finally {
      clearSession();
    }
  };

  const activeMembership = memberships.find((membership) => membership.stationId === activeStationId) || null;
  // El rol depende de la estación activa; se expone en user.role para las rutas protegidas.
  const user = account ? { ...account, role: activeMembership?.role || null } : null;

  const value = {
    user,
    token,
    loading,
    memberships,
    activeMembership,
    login,
    logout,
    selectStation,
    isAuthenticated: Boolean(token) || Boolean(account)
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

AuthProvider.propTypes = {
  children: PropTypes.node.isRequired
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return context;
};
