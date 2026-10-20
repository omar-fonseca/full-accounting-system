const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { randomBytes } = require('node:crypto');
const { loadConfig } = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const { startServer } = require('../src/index');
const Usuario = require('../src/models/usuario');
const { createTokenService } = require('../config/jwt');
const { prepare, provision } = require('../scripts/provision-identity');

let mongo, runtime, origin, config, tokens, admin, colleague, other, passwordHash;
const password = 'Una clave de prueba 123!';
const env = { JWT_SECRET: randomBytes(48).toString('hex'), MONGODB_URI: 'mongodb://127.0.0.1/test', FRONTEND_URL: 'http://localhost:5173' };
before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { dbName: 'iam_test' } });
  config = { ...loadConfig({ ...env, MONGODB_URI: mongo.getUri() }), port: 0 };
  await connectDatabase(config.mongoUri);
  await prepare();
  await disconnectDatabase();
  runtime = await startServer(config);
  origin = `http://127.0.0.1:${runtime.server.address().port}`;
  tokens = createTokenService(config);
  passwordHash = await bcrypt.hash(password, 10); // Compatibilidad con hashes existentes.
});
after(async () => { await runtime?.shutdown(); await mongo?.stop(); });
beforeEach(async () => {
  await Usuario.deleteMany({});
  await mongoose.connection.collection('auth_login_limits').deleteMany({});
  [admin, colleague, other] = await Usuario.create([
    { nombre: 'Admin', email: 'admin@test.com', contraseña: passwordHash, role: 'Administrador', station_id: 'A' },
    { nombre: 'Colaborador', email: 'col@test.com', contraseña: passwordHash, role: 'Colaborador', station_id: 'A' },
    { nombre: 'Otra estación', email: 'other@test.com', contraseña: passwordHash, role: 'Administrador', station_id: 'B' },
  ]);
});
async function request(path, { method = 'GET', actor, token, body } = {}) {
  const response = await fetch(origin + path, { method, headers: {
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    ...(actor || token ? { Authorization: `Bearer ${token || tokens.sign(actor)}` } : {}),
  }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, data, headers: response.headers };
}

test('configuración rechaza secretos ausentes/literales y origen inseguro en producción', () => {
  assert.throws(() => loadConfig({ ...env, JWT_SECRET: '' }));
  assert.throws(() => loadConfig({ ...env, JWT_SECRET: 'process.env.JWT_SECRET' }));
  assert.throws(() => loadConfig({ ...env, JWT_SECRET: 'replace_with_a_secure_secret' }));
  assert.throws(() => loadConfig({ ...env, NODE_ENV: 'production' }));
  assert.throws(() => loadConfig({ ...env, TRUST_PROXY: 'true' }));
});
test('MongoDB rechazado: nunca construir ni abrir Express y cerrar recursos', async () => {
  let closed = 0, appCreated = 0;
  await assert.rejects(startServer(config, {
    connect: async () => { throw new Error('offline'); }, disconnect: async () => { closed++; },
    createApp: () => { appCreated++; },
  }), /offline/);
  assert.equal(closed, 1); assert.equal(appCreated, 0);
});
test('MongoDB pendiente: Express no arranca antes de la resolución', async () => {
  let release, opened = 0, disconnected = 0;
  const pending = startServer(config, {
    connect: () => new Promise((resolve) => { release = resolve; }),
    disconnect: async () => { disconnected++; }, prepare: async () => ({}), isConnected: () => true,
    createApp: () => { opened++; return require('express')(); },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(opened, 0); release();
  const started = await pending; assert.equal(opened, 1);
  await Promise.all([started.shutdown(), started.shutdown()]);
  assert.equal(disconnected, 1); assert.equal(started.isReady(), false);
});
test('login bcrypt legacy y DTO estricto sin hashes', async () => {
  const login = await request('/auth/login', { method: 'POST', body: { email: admin.email, contraseña: password } });
  assert.equal(login.status, 200);
  assert.deepEqual(Object.keys(login.data.user).sort(), ['email', 'id', 'nombre', 'role', 'station_id']);
  assert.equal(login.data.expiresIn, 900);
  const me = await request('/auth/me', { token: login.data.token });
  assert.equal(me.status, 200); assert.equal(me.data.user.station_id, 'A');
  const get = await request(`/auth/usuario/${admin.id}`, { actor: admin });
  assert.equal(get.status, 200); assert.equal(get.data.contraseña, undefined);
  assert.equal(login.headers.get('cache-control'), 'no-store');
  assert.equal(JSON.stringify(admin).includes(passwordHash), false);
});
test('errores de credenciales son indistinguibles y entrada NoSQL se rechaza', async () => {
  const badPassword = await request('/auth/login', { method: 'POST', body: { email: admin.email, contraseña: 'incorrecta' } });
  const unknown = await request('/auth/login', { method: 'POST', body: { email: 'missing@test.com', contraseña: 'incorrecta' } });
  assert.equal(badPassword.status, 401); assert.deepEqual(badPassword.data, unknown.data);
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: { $ne: null }, contraseña: password } })).status, 400);
});
test('registro es privado y colaborador no puede crear cuentas', async () => {
  const body = { nombre: 'Nuevo', email: 'new@test.com', contraseña: password };
  assert.equal((await request('/auth/register', { method: 'POST', body })).status, 401);
  assert.equal((await request('/auth/register', { method: 'POST', actor: colleague, body })).status, 403);
  const created = await request('/auth/register', { method: 'POST', actor: admin, body });
  assert.equal(created.status, 201); assert.equal(created.data.token, undefined);
  assert.equal(created.data.user.station_id, 'A'); assert.equal(created.data.user.role, 'Colaborador');
  const persisted = await Usuario.findById(created.data.user.id).select('+contraseña');
  assert.equal(await bcrypt.compare(password, persisted.contraseña), true);
  assert.equal((await request('/auth/register', { method: 'POST', actor: admin, body: { ...body, station_id: 'B' } })).status, 400);
});
test('unicidad concurrente de registro devuelve 201/409 y una sola cuenta', async () => {
  const body = { nombre: 'Nuevo', email: 'race@test.com', contraseña: password };
  const result = await Promise.all([1, 2].map(() => request('/auth/register', { method: 'POST', actor: admin, body })));
  assert.deepEqual(result.map((response) => response.status).sort(), [201, 409]);
  assert.equal(await Usuario.countDocuments({ email: body.email }), 1);
});
test('aislamiento entre estaciones para lectura, escritura y baja', async () => {
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const result = await request(`/auth/usuario/${other.id}`, { actor: admin, method, body: method === 'PUT' ? { nombre: 'Intrusión' } : undefined });
    assert.equal(result.status, 404);
  }
  assert.equal((await Usuario.findById(other.id)).nombre, 'Otra estación');
  assert.equal((await request(`/auth/usuario/${admin.id}`, { actor: colleague })).status, 404);
  assert.equal((await request(`/auth/usuario/${colleague.id}`, { actor: colleague })).status, 200);
  assert.equal((await request(`/auth/usuario/${colleague.id}`, { actor: colleague, method: 'PUT', body: { nombre: 'Cambio' } })).status, 403);
});
test('tokens falsificados, expirados, algoritmo y audiencia incorrectos no autentican', async () => {
  const opts = { subject: admin.id, issuer: config.issuer, audience: config.audience, expiresIn: 900, jwtid: 'test' };
  const invalid = [
    jwt.sign({ sv: 0 }, 'process.env.JWT_SECRET', opts),
    jwt.sign({ sv: 0 }, config.secret, { ...opts, expiresIn: -1 }),
    jwt.sign({ sv: 0 }, config.secret, { ...opts, algorithm: 'HS384' }),
    jwt.sign({ sv: 0 }, config.secret, { ...opts, audience: 'another-client' }),
    jwt.sign({ sv: 0 }, config.secret, { subject: admin.id }),
  ];
  for (const token of invalid) assert.equal((await request('/auth/me', { token })).status, 401);
});
test('permisos se leen de DB; downgrade y desactivación se reflejan inmediatamente', async () => {
  const token = tokens.sign(admin);
  await Usuario.updateOne({ _id: admin.id }, { $set: { role: 'Colaborador' } });
  const me = await request('/auth/me', { token });
  assert.equal(me.data.user.role, 'Colaborador');
  assert.equal((await request('/auth/register', { token, method: 'POST', body: {} })).status, 403);
  await Usuario.updateOne({ _id: admin.id }, { $set: { active: false } });
  assert.equal((await request('/auth/me', { token })).status, 401);
});
test('logout revoca todos los JWT previos', async () => {
  const token = tokens.sign(admin);
  assert.equal((await request('/auth/logout', { token, method: 'POST' })).status, 204);
  assert.equal((await request('/auth/me', { token })).status, 401);
});
test('cambio de contraseña revoca sesiones y no permite elevar rol o estación', async () => {
  const token = tokens.sign(colleague);
  const reset = await request(`/auth/usuario/${colleague.id}`, { actor: admin, method: 'PUT', body: { contraseña: 'Nueva clave fuerte 987!' } });
  assert.equal(reset.status, 200); assert.equal(reset.data.user.contraseña, undefined);
  assert.equal((await request('/auth/me', { token })).status, 401);
  for (const body of [{ role: 'Administrador' }, { station_id: 'B' }]) {
    assert.equal((await request(`/auth/usuario/${colleague.id}`, { actor: admin, method: 'PUT', body })).status, 400);
  }
  assert.equal((await request(`/auth/usuario/${admin.id}`, { actor: admin, method: 'PUT', body: { contraseña: 'Nueva clave fuerte 987!' } })).status, 403);
});
test('baja lógica conserva datos, revoca tokens y protege administradores', async () => {
  const token = tokens.sign(colleague);
  assert.equal((await request(`/auth/usuario/${colleague.id}`, { actor: admin, method: 'DELETE' })).status, 200);
  assert.equal((await Usuario.findById(colleague.id)).active, false);
  assert.equal((await request('/auth/me', { token })).status, 401);
  assert.equal((await request(`/auth/usuario/${admin.id}`, { actor: admin, method: 'DELETE' })).status, 403);
});
test('cuenta legacy no recibe privilegios por defecto y se asigna explícitamente', async () => {
  const { insertedId } = await Usuario.collection.insertOne({ nombre: 'Legacy', email: 'LEGACY@test.com', contraseña: passwordHash });
  const credentials = { email: 'legacy@test.com', contraseña: password };
  assert.equal((await request('/auth/login', { method: 'POST', body: credentials })).status, 401);
  await provision('assign', { IAM_USER_ID: String(insertedId), IAM_ROLE: 'Colaborador', IAM_STATION_ID: 'A' });
  const login = await request('/auth/login', { method: 'POST', body: credentials });
  assert.equal(login.status, 200); assert.equal(login.data.user.role, 'Colaborador');
  await assert.rejects(provision('assign', { IAM_USER_ID: String(insertedId), IAM_ROLE: 'Administrador', IAM_STATION_ID: 'B' }));
});
test('limitación de login compartida en MongoDB y Retry-After', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'nobody@test.com', contraseña: 'incorrecta' } })).status, 401);
  const blocked = await request('/auth/login', { method: 'POST', body: { email: 'nobody@test.com', contraseña: 'incorrecta' } });
  assert.equal(blocked.status, 429); assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});
test('identificadores inválidos no llegan al repositorio', async () => {
  assert.equal((await request('/auth/usuario/not-an-id', { actor: admin })).status, 400);
});
