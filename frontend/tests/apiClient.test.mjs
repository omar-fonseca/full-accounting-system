import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

globalThis.localStorage = { getItem: () => null };
const source = await readFile(new URL('../src/services/apiClient.js', import.meta.url), 'utf8');
const loadClient = async (env) => {
  const code = source.replaceAll('import.meta.env', JSON.stringify(env))
    .replace("'axios'", JSON.stringify(import.meta.resolve('axios')));
  return (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))).default;
};

test('selecciona una base por entorno y un fallo conserva el destino del login', async () => {
  for (const PROD of [false, true]) {
    const api = await loadClient({ PROD, VITE_API_URL_DEV: 'http://localhost:5000',
      VITE_API_URL_PROD: 'https://api.example.com' });
    const destinations = [];
    api.defaults.adapter = async (config) => {
      destinations.push(config.baseURL);
      throw Object.assign(new Error('respuesta perdida'), { code: 'ERR_NETWORK', config });
    };
    await assert.rejects(api.post('/auth/login', { email: 'sample@example.com' }));
    await assert.rejects(api.post('/auth/login', { email: 'sample@example.com' }));
    assert.deepEqual(destinations, Array(2).fill(PROD ? 'https://api.example.com' : 'http://localhost:5000'));
    await assert.rejects(api.get('https://other.example.com/auth/me'));
    assert.equal(destinations.length, 2);
  }
});

test('producción exige configuración explícita y HTTPS', async () => {
  await assert.rejects(loadClient({ PROD: true }));
  await assert.rejects(loadClient({ PROD: true, VITE_API_URL_PROD: 'http://localhost:5000' }));
});

test('retry conserva clave, payload y estación, y una nueva venta recibe otra clave', async () => {
  const react = 'data:text/javascript,' + encodeURIComponent(
    'export const useCallback=f=>f; export const useEffect=()=>{}; export const useRef=v=>({current:v}); export const useState=v=>[v,()=>{}];');
  const calls = [];
  globalThis.koreTestSales = { createSale: async (...args) => { calls.push(args); throw new Error('perdida'); } };
  const service = 'data:text/javascript,export default globalThis.koreTestSales';
  const constants = 'data:text/javascript,export const ACTIVE_STATION_KEY="activeStationId"';
  const hookSource = (await readFile(new URL('../src/features/dashboard/hooks/useSales.js', import.meta.url), 'utf8'))
    .replace("'react'", JSON.stringify(react))
    .replace("'../services/salesService'", JSON.stringify(service))
    .replace("'../../../services/apiClient'", JSON.stringify(constants));
  const { useSales } = await import('data:text/javascript;base64,' + Buffer.from(hookSource).toString('base64'));
  let station = 'station-a';
  globalThis.localStorage = { getItem: () => station };
  const hook = useSales({ autoFetch: false });
  const payload = { items: [{ quantity: 2 }] };
  await assert.rejects(hook.createSale(payload));
  payload.items[0].quantity = 8;
  station = 'station-b';
  await assert.rejects(hook.retry());
  assert.deepEqual(calls[1], calls[0]);
  await assert.rejects(hook.createSale(payload));
  assert.notEqual(calls[2][1], calls[0][1]);
  assert.equal(calls[2][2], 'station-b');
  delete globalThis.koreTestSales;
});
