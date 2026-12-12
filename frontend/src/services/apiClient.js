import axios from 'axios';

export const ACCESS_TOKEN_KEY = 'accessToken';
export const ACTIVE_STATION_KEY = 'activeStationId';

const configuredUrl = import.meta.env.PROD
  ? import.meta.env.VITE_API_URL_PROD
  : (import.meta.env.VITE_API_URL_DEV || 'http://localhost:5000');

if (!configuredUrl) throw new Error('Configura VITE_API_URL_PROD para compilar el cliente de producción');
const apiUrl = new URL(configuredUrl);
if (!['http:', 'https:'].includes(apiUrl.protocol) || apiUrl.username || apiUrl.password
    || apiUrl.search || apiUrl.hash) {
  throw new Error('La URL de la API debe ser una dirección HTTP válida sin credenciales');
}
if (import.meta.env.PROD && apiUrl.protocol !== 'https:') {
  throw new Error('La API de producción requiere HTTPS');
}

const api = axios.create({
  baseURL: apiUrl.href.replace(/\/$/, ''),
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use((config) => {
  // Impide que una URL absoluta o una base por solicitud redirija credenciales.
  const destination = new URL(config.url, apiUrl);
  if (destination.origin !== apiUrl.origin || (config.baseURL && config.baseURL !== api.defaults.baseURL)) {
    throw new Error('El destino de la solicitud debe pertenecer a la API configurada');
  }
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  const stationId = localStorage.getItem(ACTIVE_STATION_KEY);
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  if (stationId && !config.headers['X-Station-Id']) config.headers['X-Station-Id'] = stationId;
  return config;
});

export default api;
