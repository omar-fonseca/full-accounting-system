import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';

// Ejecuta los componentes y el router reales en memoria. Axios usa un adaptador
// sintético, de modo que los datos de prueba permanecen dentro del proceso.
test('login, invitación y autorización de rutas con React Router actualizado', async () => {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key)
  };
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  let view;
  try {
    const { MemoryRouter, Routes, Route, useLocation } = await import('react-router-dom');
    const { AuthProvider } = await vite.ssrLoadModule('/src/contexts/AuthContext.jsx');
    const { default: Login } = await vite.ssrLoadModule('/src/features/auth/LoginRegisterPage.jsx');
    const { default: Protected } = await vite.ssrLoadModule('/src/components/ProtectedRoute.jsx');
    const { default: api } = await vite.ssrLoadModule('/src/services/apiClient.js');
    let allowedRole = 'ADMIN';
    let requests = 0;
    api.defaults.adapter = async (config) => {
      requests++;
      if (config.url === '/auth/login') {
        const body = JSON.parse(config.data);
        if (body.password !== 'synthetic-password') {
          throw { response: { data: { message: 'Credenciales inválidas' } } };
        }
      }
      const data = { success: true, data: {
        user: { _id: 'sample', nombre: 'Prueba' },
        accessToken: 'synthetic-test-session',
        memberships: [{ stationId: 'sample-station', role: allowedRole }]
      } };
      return { data, status: 200, headers: {}, config };
    };
    const h = React.createElement;
    function Location() { return h('output', { id: 'route' }, useLocation().pathname + useLocation().search); }
    const mount = async (path) => {
      await act(async () => {
        view = TestRenderer.create(h(AuthProvider, null,
          h(MemoryRouter, { initialEntries: [path] },
            h(Location),
            h(Routes, null,
              h(Route, { path: '/', element: h('p', null, 'Inicio') }),
              h(Route, { path: '/loginregister', element: h(Login) }),
              h(Route, { element: h(Protected, { allowedRoles: ['ADMIN', 'PROPIETARIO'] }) },
                h(Route, { path: '/admindashboard', element: h('p', null, 'Panel autorizado') }))
            ))));
      });
    };
    const location = () => view.root.findByProps({ id: 'route' }).children.join('');
    await mount('/admindashboard');
    assert.equal(location(), '/loginregister?mode=login');
    const input = (name, value) => view.root.findByProps({ name }).props.onChange({ target: { name, value } });
    await act(async () => input('email', 'test@example.com'));
    await act(async () => input('password', 'incorrecta'));
    await act(async () => view.root.findByType('form').props.onSubmit({ preventDefault() {} }));
    assert.equal(location(), '/loginregister?mode=login');
    assert.ok(JSON.stringify(view.toJSON()).includes('Credenciales inválidas'));
    await act(async () => input('password', 'synthetic-password'));
    await act(async () => view.root.findByType('form').props.onSubmit({ preventDefault() {} }));
    assert.equal(location(), '/admindashboard');
    assert.equal(storage.get('activeStationId'), 'sample-station');
    await act(async () => view.unmount());

    // Remontar conserva la sesión y verifica /auth/me antes de autorizar.
    await mount('/admindashboard');
    assert.equal(location(), '/admindashboard');
    await act(async () => view.unmount());
    allowedRole = 'OPERARIO';
    await mount('/admindashboard');
    assert.equal(location(), '/');
    await act(async () => view.unmount());

    storage.clear();
    await mount('/loginregister?mode=register');
    assert.ok(JSON.stringify(view.toJSON()).includes('Acceso por invitación'));
    const before = requests;
    const back = view.root.findAllByType('button').find((button) => button.children.includes('YA TENGO CUENTA'));
    await act(async () => back.props.onClick());
    assert.equal(location(), '/loginregister?mode=login');
    assert.equal(requests, before);
  } finally {
    if (view) await act(async () => view.unmount());
    await vite.close();
    delete globalThis.localStorage;
  }
});
