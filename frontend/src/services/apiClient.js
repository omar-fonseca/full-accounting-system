import axios from 'axios';
import { clearSession, getAccessToken } from './sessionStore';

const baseURL = import.meta.env.MODE === 'development'
  ? (import.meta.env.VITE_API_URL_DEV || 'http://localhost:5000')
  : import.meta.env.VITE_API_URL_PROD;
const api = axios.create({ baseURL, timeout: 15000 });

api.interceptors.request.use((config) => {
  // Este cliente solo acepta rutas relativas al backend configurado.
  if (!baseURL || config.baseURL !== baseURL || !config.url?.startsWith('/') ||
      config.url.startsWith('//') || config.url.includes('\\')) throw new Error('Destino API inválido.');
  const token = getAccessToken();
  config.headers.delete('Authorization');
  if (token && config.url !== '/auth/login') {
    config.headers.set('Authorization', `Bearer ${token}`);
    config.sessionToken = token;
  }
  return config;
});
api.interceptors.response.use((response) => response, (error) => {
  if (error.response?.status === 401 && error.config?.sessionToken) {
    // Una respuesta tardía de una sesión antigua no cierra una sesión nueva.
    clearSession(error.config.sessionToken);
  }
  return Promise.reject(error);
});
export default api;
