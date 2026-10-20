# IAM — código completo por archivo
Contenido exacto de los archivos implementados. Cada bloque reemplaza el archivo indicado; los archivos nuevos se añaden conservando frontend/, backend/src/ y backend/config/. Consultar 10-IAM-implementacion.md para preparación de cuentas, variables y despliegue. Los lockfiles actualizados permanecen en sus carpetas y deben acompañar a package.json.

## 1. Infraestructura y bootstrap

### backend/config/env.js

```javascript
function loadConfig(env = process.env) {
  const required = (key) => {
    const value = env[key]?.trim();
    if (!value) throw new Error(`Configuración requerida: ${key}`);
    return value;
  };
  const secret = required('JWT_SECRET');
  if (Buffer.byteLength(secret) < 32 || /process\.env|replace_with|change.me/i.test(secret)) throw new Error('JWT_SECRET debe ser aleatorio, privado y tener al menos 32 bytes.');
  const mongoUri = required('MONGODB_URI');
  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) throw new Error('MONGODB_URI inválida.');
  const origin = required('FRONTEND_URL');
  const url = new URL(origin);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) throw new Error('FRONTEND_URL debe ser un origen HTTP(S) sin ruta.');
  const production = env.NODE_ENV === 'production';
  if (production && url.protocol !== 'https:') throw new Error('Producción requiere FRONTEND_URL HTTPS.');
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT inválido.');
  const trustProxy = env.TRUST_PROXY?.trim();
  if (trustProxy && !['loopback', 'linklocal', 'uniquelocal'].includes(trustProxy) &&
      !/^[\da-fA-F.:/]+(?:\s*,\s*[\da-fA-F.:/]+)*$/.test(trustProxy)) throw new Error('TRUST_PROXY debe identificar IPs/CIDRs de proxies confiables.');
  return Object.freeze({ port, mongoUri, origin, production, secret,
    issuer: 'accounting-sc', audience: 'accounting-sc-web', tokenSeconds: 900,
    trustProxy: trustProxy ? trustProxy.split(',').map((item) => item.trim()) : false });
}
module.exports = { loadConfig };
```
### backend/config/database.js

```javascript
const mongoose = require('mongoose');
async function connectDatabase(uri) {
  mongoose.set('bufferCommands', false);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false });
}
module.exports = { connectDatabase, disconnectDatabase: () => mongoose.disconnect() };
```
### backend/src/index.js

```javascript
const path = require('node:path');
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const { randomBytes } = require('node:crypto');
const { loadConfig } = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const { createTokenService } = require('../config/jwt');
const Usuario = require('./models/usuario');
const { createUserRepository } = require('./repositories/userRepository');
const { createIdentityService } = require('./services/identityService');
const { createRequireAuth } = require('./middlewares/requireAuth');
const { createLoginLimiter } = require('./middlewares/loginLimiter');
const { createApp } = require('./app');
async function startServer(config, dependencies = {}) {
  const connect = dependencies.connect || connectDatabase;
  const disconnect = dependencies.disconnect || disconnectDatabase;
  const prepare = dependencies.prepare || (async () => {
    const indexes = await Usuario.collection.indexes();
    if (!indexes.some((index) => index.unique && index.key.email === 1 && Object.keys(index.key).length === 1)) {
      throw new Error('Falta índice único de email; ejecutar npm run iam:prepare primero.');
    }
    const limits = mongoose.connection.collection('auth_login_limits');
    await limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const repository = createUserRepository(Usuario);
    const tokens = createTokenService(config);
    const dummyHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
    return {
      service: createIdentityService(repository, tokens, config, dummyHash),
      requireAuth: createRequireAuth(tokens, repository), loginLimiter: createLoginLimiter(limits),
    };
  });
  let server;
  let stopping = false;
  let stopPromise;
  const ready = () => !stopping && (dependencies.isConnected ? dependencies.isConnected() : mongoose.connection.readyState === 1);
  const shutdown = () => {
    if (stopPromise) return stopPromise;
    stopping = true;
    stopPromise = (async () => {
      const timer = setTimeout(() => { server?.closeAllConnections(); process.exitCode = 1; }, 10000);
      timer.unref();
      try {
        if (server) await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve());
          server.closeIdleConnections?.();
        });
      } finally {
        try { await disconnect(); }
        finally { clearTimeout(timer); }
      }
    })();
    return stopPromise;
  };
  try {
    await connect(config.mongoUri);
    const components = await prepare();
    const app = (dependencies.createApp || createApp)({ config, ...components, isReady: ready });
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(config.port, () => resolve(listener));
      listener.once('error', reject);
    });
    return { server, shutdown, isReady: ready };
  } catch (error) {
    await shutdown();
    throw error;
  }
}
async function main() {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
  let running;
  let stopping = false;
  const stop = async (exitCode) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = exitCode;
    const deadline = setTimeout(() => process.exit(1), 15000);
    deadline.unref();
    try { await running?.shutdown(); }
    catch { process.exitCode = 1; }
    finally { clearTimeout(deadline); }
  };
  process.on('SIGTERM', () => { if (running) void stop(0); else stopping = true; });
  process.on('SIGINT', () => { if (running) void stop(0); else stopping = true; });
  try {
    running = await startServer(loadConfig());
    if (stopping) { stopping = false; await stop(0); return; }
    mongoose.connection.on('disconnected', () => void stop(1));
    running.server.on('error', () => void stop(1));
    console.info('API lista. MongoDB conectado.');
  } catch (error) {
    console.error(`Arranque cancelado (${error.name}). Revisa configuración, conexión e índices IAM.`);
    process.exitCode = 1;
  }
}
if (require.main === module) void main();
module.exports = { startServer };
```
### backend/src/app.js

```javascript
const express = require('express');
const cors = require('cors');
const { randomUUID } = require('node:crypto');
const { createAuthRoutes } = require('./routes/authUsuarios');
const { errorHandler } = require('./utils/http');
function createApp({ config, service, requireAuth, loginLimiter, isReady }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use((_req, res, next) => {
    res.set({ 'X-Request-Id': randomUUID(), 'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" });
    if (config.production) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use(cors({ origin: config.origin, methods: ['GET', 'POST', 'PUT', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization'] }));
  app.get('/health/live', (_req, res) => res.json({ status: 'alive' }));
  app.get('/health/ready', (_req, res) => {
    const ready = isReady();
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable' });
  });
  app.use('/auth', (_req, res, next) => isReady() ? next() : res.status(503).json({ code: 'UNAVAILABLE', message: 'Servicio temporalmente no disponible.' }));
  app.use(express.json({ limit: '16kb' }));
  app.use('/auth', createAuthRoutes({ service, requireAuth, loginLimiter }));
  app.use((_req, res) => res.status(404).json({ code: 'NOT_FOUND', message: 'Recurso no encontrado.' }));
  app.use(errorHandler);
  return app;
}
module.exports = { createApp };
```
### backend/.env.example

```text
PORT=5000
MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/DATABASE_NAME?appName=Cluster0
FRONTEND_URL=http://localhost:5173
JWT_SECRET=replace_with_a_secure_secret
NODE_ENV=development
# En producción configurar únicamente IPs/CIDRs del proxy real. No usar true.
TRUST_PROXY=
```
### backend/package.json

```json
{
  "name": "backend",
  "version": "1.0.0",
  "engines": { "node": ">=22" },
  "main": "src/index.js",
  "scripts": {
    "test": "node --test test/*.test.js",
    "start": "node src/index.js",
    "iam:prepare": "node scripts/provision-identity.js prepare",
    "iam:bootstrap": "node scripts/provision-identity.js bootstrap",
    "iam:assign": "node scripts/provision-identity.js assign"
  },
  "keywords": [],
  "author": "",
  "license": "ISC",
  "description": "",
  "dependencies": {
    "bcrypt": "^5.1.1",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.21.0",
    "jsonwebtoken": "^9.0.2",
    "mongoose": "^8.8.0"
  },
  "devDependencies": {
    "mongodb-memory-server": "^10.4.3"
  }
}
```

## 2. Dominio, DTO y controladores

### backend/src/constants/roles.js

```javascript
const ROLES = Object.freeze({ ADMIN: 'Administrador', COLLABORATOR: 'Colaborador' });
const STATION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
function hasIdentity(user) {
  return Boolean(user && user.active === true && Object.values(ROLES).includes(user.role) &&
    typeof user.station_id === 'string' && STATION_PATTERN.test(user.station_id));
}
module.exports = { ROLES, STATION_PATTERN, hasIdentity };
```
### backend/src/models/usuario.js

```javascript
const mongoose = require('mongoose');
const { ROLES, STATION_PATTERN } = require('../constants/roles');
const usuarioSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254 },
  contraseña: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: Object.values(ROLES) },
  station_id: { type: String, required: true, match: STATION_PATTERN },
  active: { type: Boolean, default: true, required: true },
  tokenVersion: { type: Number, default: 0, min: 0, select: false },
}, { timestamps: true, optimisticConcurrency: true });
function stripSecrets(_document, value) {
  delete value.contraseña; delete value.tokenVersion; delete value.__v;
  return value;
}
usuarioSchema.set('toJSON', { transform: stripSecrets });
usuarioSchema.set('toObject', { transform: stripSecrets });
module.exports = mongoose.model('Usuario', usuarioSchema);
```
### backend/src/dto/userDto.js

```javascript
function userDto(user) {
  return { id: String(user._id), nombre: user.nombre, email: user.email, role: user.role, station_id: user.station_id };
}
module.exports = { userDto };
```
### backend/src/validations/identity.js

```javascript
const { HttpError } = require('../utils/http');
const { ROLES } = require('../constants/roles');
const invalid = () => { throw new HttpError(400, 'INVALID_INPUT', 'Revisa los campos enviados.'); };
function bodyFields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !allowed.includes(key))) invalid();
  return body;
}
function email(value) {
  if (typeof value !== 'string' || value.length > 254) invalid();
  const normalized = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) invalid();
  return normalized;
}
function password(value, newPassword = false) {
  if (typeof value !== 'string' || !value.length || Buffer.byteLength(value, 'utf8') > 72 || (newPassword && value.length < 12)) invalid();
  return value;
}
function name(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 100) invalid();
  return value.trim();
}
function loginInput(body) {
  bodyFields(body, ['email', 'contraseña']);
  return { email: email(body.email), contraseña: password(body.contraseña) };
}
function registrationInput(body) {
  bodyFields(body, ['nombre', 'email', 'contraseña', 'role']);
  const role = body.role ?? ROLES.COLLABORATOR;
  if (!Object.values(ROLES).includes(role)) invalid();
  return { nombre: name(body.nombre), email: email(body.email), contraseña: password(body.contraseña, true), role };
}
function updateInput(body) {
  bodyFields(body, ['nombre', 'email', 'contraseña', 'contraseñaActual']);
  const result = {};
  if (body.nombre !== undefined) result.nombre = name(body.nombre);
  if (body.email !== undefined) result.email = email(body.email);
  if (body.contraseña !== undefined) result.contraseña = password(body.contraseña, true);
  if (!Object.keys(result).length) invalid();
  if (body.contraseñaActual !== undefined) result.contraseñaActual = password(body.contraseñaActual);
  return result;
}
function userId(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) invalid();
  return value.toLowerCase();
}
module.exports = { loginInput, registrationInput, updateInput, userId };
```
### backend/src/repositories/userRepository.js

```javascript
function createUserRepository(Usuario) {
  const emailQuery = (email) => ({ email: { $regex: '^' + email.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&') + '$', $options: 'i' } });
  return {
    async credentials(email) {
      // Compatibilidad con mayúsculas legacy; rechazar identidades ambiguas.
      const matches = await Usuario.find(emailQuery(email)).select('+contraseña +tokenVersion').limit(2);
      return matches.length === 1 ? matches[0] : null;
    },
    emailExists: (email) => Usuario.exists(emailQuery(email)),
    findIdentity: (id) => Usuario.findById(id).select('+tokenVersion'),
    findScoped: (id, station) => Usuario.findOne({ _id: id, station_id: station, active: true }),
    findScopedCredentials: (id, station) => Usuario.findOne({ _id: id, station_id: station, active: true }).select('+contraseña +tokenVersion'),
    create: (data) => Usuario.create(data),
    save: (user) => user.save(),
    revoke: (id, station) => Usuario.updateOne({ _id: id, station_id: station }, { $inc: { tokenVersion: 1, __v: 1 } }),
    deactivateCollaborator: (id, station, role) => Usuario.findOneAndUpdate(
      { _id: id, station_id: station, role, active: true },
      { $set: { active: false }, $inc: { tokenVersion: 1, __v: 1 } }, { new: true }),
  };
}
module.exports = { createUserRepository };
```
### backend/src/services/identityService.js

```javascript
const bcrypt = require('bcrypt');
const { ROLES, hasIdentity } = require('../constants/roles');
const { userDto } = require('../dto/userDto');
const { HttpError } = require('../utils/http');
const unauthorized = () => new HttpError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña inválidos.');
const missing = () => new HttpError(404, 'USER_NOT_FOUND', 'Usuario no encontrado.');
function createIdentityService(repository, tokens, config, dummyHash) {
  return {
    async login(input) {
      const user = await repository.credentials(input.email);
      const matches = await bcrypt.compare(input.contraseña, user?.contraseña || dummyHash);
      if (!matches || !hasIdentity(user)) throw unauthorized();
      return { token: tokens.sign(user), expiresIn: config.tokenSeconds, user: userDto(user) };
    },
    async register(actor, input) {
      if (actor.role !== ROLES.ADMIN) throw new HttpError(403, 'FORBIDDEN', 'Acceso denegado.');
      if (await repository.emailExists(input.email)) throw new HttpError(409, 'EMAIL_CONFLICT', 'El correo ya está registrado.');
      const user = await repository.create({
        ...input, contraseña: await bcrypt.hash(input.contraseña, 12),
        station_id: actor.station_id, active: true, tokenVersion: 0,
      });
      return userDto(user);
    },
    async getUser(actor, id) {
      if (actor.role !== ROLES.ADMIN && actor.id !== id) throw missing();
      const user = await repository.findScoped(id, actor.station_id);
      if (!user) throw missing();
      return userDto(user);
    },
    async updateUser(actor, id, input) {
      if (actor.role !== ROLES.ADMIN) throw new HttpError(403, 'FORBIDDEN', 'Acceso denegado.');
      const user = await repository.findScopedCredentials(id, actor.station_id);
      if (!user) throw missing();
      if (user.role === ROLES.ADMIN && actor.id !== id) throw new HttpError(403, 'FORBIDDEN', 'No puedes modificar otro administrador.');
      const sensitive = input.email !== undefined || input.contraseña !== undefined;
      if (actor.id === id && sensitive && (!input.contraseñaActual || !await bcrypt.compare(input.contraseñaActual, user.contraseña))) {
        throw new HttpError(403, 'PASSWORD_REQUIRED', 'Confirma tu contraseña actual.');
      }
      if (input.email !== undefined && input.email !== user.email && await repository.emailExists(input.email)) {
        throw new HttpError(409, 'EMAIL_CONFLICT', 'El correo ya está registrado.');
      }
      if (input.nombre !== undefined) user.nombre = input.nombre;
      if (input.email !== undefined) user.email = input.email;
      if (input.contraseña !== undefined) user.contraseña = await bcrypt.hash(input.contraseña, 12);
      if (sensitive) user.tokenVersion += 1;
      await repository.save(user);
      return userDto(user);
    },
    async deleteUser(actor, id) {
      if (actor.role !== ROLES.ADMIN) throw new HttpError(403, 'FORBIDDEN', 'Acceso denegado.');
      if (id === actor.id) throw new HttpError(403, 'FORBIDDEN', 'No puedes desactivar tu propia cuenta.');
      const user = await repository.findScoped(id, actor.station_id);
      if (!user) throw missing();
      if (user.role !== ROLES.COLLABORATOR) throw new HttpError(403, 'FORBIDDEN', 'La baja de administradores requiere gestión operativa.');
      if (!await repository.deactivateCollaborator(id, actor.station_id, ROLES.COLLABORATOR)) throw missing();
    },
    logout: (actor) => repository.revoke(actor.id, actor.station_id),
  };
}
module.exports = { createIdentityService };
```
### backend/src/utils/http.js

```javascript
class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
function errorHandler(error, _req, res, _next) {
  if (res.headersSent) return _next(error);
  if (error.code === 11000) return res.status(409).json({ code: 'EMAIL_CONFLICT', message: 'El correo ya está registrado.' });
  if (error.name === 'VersionError') return res.status(409).json({ code: 'CONFLICT', message: 'Los datos cambiaron. Vuelve a consultar.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ code: 'BODY_LIMIT', message: 'Solicitud demasiado grande.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ code: 'INVALID_JSON', message: 'JSON inválido.' });
  if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ code: 'INVALID_INPUT', message: 'Datos inválidos.' });
  const status = error instanceof HttpError ? error.status : 500;
  if (status >= 500) console.error(JSON.stringify({ event: 'request_failed', type: error.name }));
  return res.status(status).json({
    code: error instanceof HttpError ? error.code : 'INTERNAL_ERROR',
    message: error instanceof HttpError ? error.message : 'Error interno del servidor.' });
}
module.exports = { HttpError, asyncHandler, errorHandler };
```
### backend/src/controllers/authController.js

```javascript
const { loginInput, registrationInput } = require('../validations/identity');
function createAuthController(service) {
  return {
    async iniciarSesion(req, res) {
      res.json({ message: 'Inicio de sesión exitoso.', ...await service.login(loginInput(req.body)) });
    },
    async registrarUsuario(req, res) {
      const user = await service.register(req.user, registrationInput(req.body));
      res.status(201).json({ message: 'Usuario registrado exitosamente.', user });
    },
    me(req, res) { res.json({ user: req.user }); },
    async logout(req, res) { await service.logout(req.user); res.sendStatus(204); },
  };
}
module.exports = { createAuthController };
```
### backend/src/controllers/usuarioController.js

```javascript
const { userId, updateInput } = require('../validations/identity');
function createUsuarioController(service) {
  return {
    async obtenerUsuario(req, res) { res.json(await service.getUser(req.user, userId(req.params.id))); },
    async actualizarUsuario(req, res) {
      const user = await service.updateUser(req.user, userId(req.params.id), updateInput(req.body));
      res.json({ message: 'Usuario actualizado exitosamente.', user });
    },
    async eliminarUsuario(req, res) {
      await service.deleteUser(req.user, userId(req.params.id));
      res.json({ message: 'Usuario desactivado exitosamente.' });
    },
  };
}
module.exports = { createUsuarioController };
```
### backend/scripts/provision-identity.js

```javascript
const path = require('node:path');
const bcrypt = require('bcrypt');
const Usuario = require('../src/models/usuario');
const { loadConfig } = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const { registrationInput, userId } = require('../src/validations/identity');
const { ROLES, STATION_PATTERN } = require('../src/constants/roles');
const { createUserRepository } = require('../src/repositories/userRepository');

async function prepare() {
  // Solo inspección e índice aditivo; no normaliza ni elimina usuarios.
  const duplicate = await Usuario.collection.aggregate([
    { $match: { email: { $type: 'string' } } },
    { $group: { _id: { $toLower: { $trim: { input: '$email' } } }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } }, { $limit: 1 },
  ]).hasNext();
  if (duplicate) throw new Error('Existen correos ambiguos. Resolverlos antes de preparar IAM.');
  await Usuario.collection.createIndex({ email: 1 }, { unique: true });
  console.info('Índice de email preparado. No se modificaron cuentas.');
}
async function provision(mode, env = process.env) {
  if (mode === 'prepare') return prepare();
  if (!STATION_PATTERN.test(env.IAM_STATION_ID || '')) throw new Error('IAM_STATION_ID requerida e inválida si contiene espacios.');
  const repository = createUserRepository(Usuario);
  if (mode === 'bootstrap') {
    const input = registrationInput({
      nombre: env.IAM_ADMIN_NAME, email: env.IAM_ADMIN_EMAIL,
      contraseña: env.IAM_ADMIN_PASSWORD, role: ROLES.ADMIN,
    });
    if (await Usuario.exists({ station_id: env.IAM_STATION_ID, role: ROLES.ADMIN, active: true })) throw new Error('La estación ya tiene un administrador.');
    if (await repository.emailExists(input.email)) throw new Error('La cuenta existe. Para una cuenta legacy utiliza assign.');
    await Usuario.create({ ...input, contraseña: await bcrypt.hash(input.contraseña, 12),
      station_id: env.IAM_STATION_ID, active: true, tokenVersion: 0 });
    console.info('Administrador creado. Elimina las variables IAM_ADMIN_PASSWORD del entorno.');
    return;
  }
  if (mode === 'assign') {
    const id = userId(env.IAM_USER_ID);
    if (!Object.values(ROLES).includes(env.IAM_ROLE)) throw new Error('IAM_ROLE debe ser Administrador o Colaborador.');
    const user = await Usuario.collection.findOne({ _id: new (require('mongoose').Types.ObjectId)(id) });
    if (!user || user.role || user.station_id) throw new Error('Solo se asignan cuentas legacy sin rol ni estación.');
    const matches = await Usuario.collection.countDocuments({ email: user.email });
    if (matches !== 1) throw new Error('Identidad ambigua; resolver antes de asignar.');
    const result = await Usuario.collection.updateOne(
      { _id: user._id, role: { $exists: false }, station_id: { $exists: false } },
      { $set: { role: env.IAM_ROLE, station_id: env.IAM_STATION_ID, active: true, updatedAt: new Date() },
        $inc: { tokenVersion: 1, __v: 1 } });
    if (result.modifiedCount !== 1) throw new Error('La cuenta cambió. Revisar asignación.');
    console.info('Rol y estación asignados; contraseña conservada y sesiones revocadas.');
    return;
  }
  throw new Error('Comando esperado: prepare, bootstrap o assign.');
}
async function main() {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
  try {
    const config = loadConfig();
    await connectDatabase(config.mongoUri);
    await provision(process.argv[2]);
  } catch (error) {
    console.error(error.name === 'MongoServerError' || error.name.includes('Mongo') ?
      'Operación IAM fallida. Revisa conexión, índices y duplicados.' : error.message);
    process.exitCode = 1;
  } finally { await disconnectDatabase(); }
}
if (require.main === module) void main();
module.exports = { provision, prepare };
```

## 3. JWT, autenticación y RBAC

### backend/config/jwt.js

```javascript
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
function createTokenService(config) {
  return {
    sign(user) {
      return jwt.sign({ sv: user.tokenVersion }, config.secret, {
        algorithm: 'HS256', subject: String(user._id), jwtid: randomUUID(),
        issuer: config.issuer, audience: config.audience, expiresIn: config.tokenSeconds });
    },
    verify(token) {
      const claims = jwt.verify(token, config.secret, {
        algorithms: ['HS256'], issuer: config.issuer, audience: config.audience, maxAge: config.tokenSeconds });
      if (typeof claims !== 'object' || !/^[a-f\d]{24}$/i.test(claims.sub) ||
          !Number.isSafeInteger(claims.sv) || claims.sv < 0 ||
          !Number.isInteger(claims.exp) || !Number.isInteger(claims.iat) || !claims.jti) throw new Error('Invalid token claims');
      return claims;
    },
  };
}
module.exports = { createTokenService };
```
### backend/src/middlewares/requireAuth.js

```javascript
const { hasIdentity } = require('../constants/roles');
const { userDto } = require('../dto/userDto');
const { HttpError, asyncHandler } = require('../utils/http');
function createRequireAuth(tokens, repository) {
  return asyncHandler(async function requireAuth(req, _res, next) {
    const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.get('Authorization') || '');
    if (!match || match[1].length > 4096) throw new HttpError(401, 'UNAUTHORIZED', 'Inicia sesión.');
    let claims;
    try { claims = tokens.verify(match[1]); }
    catch { throw new HttpError(401, 'UNAUTHORIZED', 'Sesión inválida o expirada.'); }
    const user = await repository.findIdentity(claims.sub);
    if (!hasIdentity(user) || user.tokenVersion !== claims.sv) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Sesión revocada o usuario no habilitado.');
    }
    req.user = Object.freeze(userDto(user));
    next();
  });
}
module.exports = { createRequireAuth };
```
### backend/src/middlewares/requireRole.js

```javascript
const { ROLES } = require('../constants/roles');
function requireRole(roles) {
  if (!Array.isArray(roles) || !roles.length || roles.some((role) => !Object.values(ROLES).includes(role))) throw new Error('Lista de roles inválida.');
  const allowed = new Set(roles);
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Inicia sesión.' });
    if (!allowed.has(req.user.role)) return res.status(403).json({ code: 'FORBIDDEN', message: 'Acceso denegado.' });
    next();
  };
}
module.exports = { requireRole };
```
### backend/src/middlewares/loginLimiter.js

```javascript
const { createHash } = require('node:crypto');
const { HttpError, asyncHandler } = require('../utils/http');
function createLoginLimiter(collection, now = Date.now) {
  const windowMs = 15 * 60 * 1000;
  async function hit(key, limit, time) {
    const bucket = Math.floor(time / windowMs);
    const id = createHash('sha256').update(`${key}:${bucket}`).digest('hex');
    const filter = { _id: id };
    const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } };
    let record;
    try { record = await collection.findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after', includeResultMetadata: false }); }
    catch (error) {
      if (error.code !== 11000) throw error;
      record = await collection.findOneAndUpdate(filter, { $inc: { count: 1 } }, { returnDocument: 'after', includeResultMetadata: false });
    }
    return record && record.count <= limit;
  }
  return asyncHandler(async (req, res, next) => {
    const time = now();
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : '';
    let allowed;
    try {
      const ipAllowed = await hit(`ip:${req.ip}`, 30, time);
      allowed = ipAllowed && await hit(`pair:${req.ip}:${email}`, 10, time);
    } catch { throw new HttpError(503, 'AUTH_UNAVAILABLE', 'Autenticación temporalmente no disponible.'); }
    if (!allowed) {
      res.set('Retry-After', String(Math.ceil((windowMs - time % windowMs) / 1000)));
      throw new HttpError(429, 'RATE_LIMITED', 'Demasiados intentos. Inténtalo más tarde.');
    }
    next();
  });
}
module.exports = { createLoginLimiter };
```
### backend/src/routes/authUsuarios.js

```javascript
const express = require('express');
const { ROLES } = require('../constants/roles');
const { requireRole } = require('../middlewares/requireRole');
const { asyncHandler } = require('../utils/http');
const { createAuthController } = require('../controllers/authController');
const { createUsuarioController } = require('../controllers/usuarioController');
function createAuthRoutes({ service, requireAuth, loginLimiter }) {
  const router = express.Router();
  const auth = createAuthController(service);
  const users = createUsuarioController(service);
  router.post('/login', loginLimiter, asyncHandler(auth.iniciarSesion));
  router.use(requireAuth);
  router.get('/me', auth.me);
  router.post('/logout', asyncHandler(auth.logout));
  router.post('/register', requireRole([ROLES.ADMIN]), asyncHandler(auth.registrarUsuario));
  router.get('/usuario/:id', asyncHandler(users.obtenerUsuario));
  router.put('/usuario/:id', requireRole([ROLES.ADMIN]), asyncHandler(users.actualizarUsuario));
  router.delete('/usuario/:id', requireRole([ROLES.ADMIN]), asyncHandler(users.eliminarUsuario));
  return router;
}
module.exports = { createAuthRoutes };
```

## 4. Frontend y protección de rutas

### frontend/src/services/sessionStore.js

```javascript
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
```
### frontend/src/services/apiClient.js

```javascript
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
```
### frontend/src/contexts/authContext.js

```javascript
import { createContext, useContext } from 'react';
export const AuthContext = createContext(null);
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth requiere AuthProvider.');
  return context;
}
```
### frontend/src/contexts/AuthProvider.jsx

```jsx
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
```
### frontend/src/features/auth/roles.js

```javascript
export const ROLES = Object.freeze({ ADMIN: 'Administrador', COLLABORATOR: 'Colaborador' });
export function dashboardFor(role) {
  if (role === ROLES.ADMIN) return '/admin-dashboard';
  if (role === ROLES.COLLABORATOR) return '/collaborator-dashboard';
  return '/unauthorized';
}
```
### frontend/src/routes/PublicRoute.jsx

```jsx
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/authContext';
import { dashboardFor } from '../features/auth/roles';
export default function PublicRoute() {
  const { user } = useAuth();
  return user ? <Navigate to={dashboardFor(user.role)} replace /> : <Outlet />;
}
```
### frontend/src/routes/ProtectedRoute.jsx

```jsx
import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/authContext';

export default function ProtectedRoute({ roles }) {
  const { user, token, refresh } = useAuth();
  const { pathname } = useLocation();
  const [check, setCheck] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    refresh(controller.signal).then(() => {
      if (!controller.signal.aborted) setCheck({ token, pathname, ok: true });
    }).catch(() => {
      if (!controller.signal.aborted) setCheck({ token, pathname, ok: false });
    });
    return () => controller.abort();
  }, [token, pathname, refresh, retry]);
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/unauthorized" replace />;
  if (check?.token !== token || check?.pathname !== pathname) return <p role="status">Verificando sesión…</p>;
  if (!check.ok) return <section role="alert">No fue posible verificar la sesión. <button onClick={() => { setCheck(null); setRetry((value) => value + 1); }}>Reintentar</button></section>;
  return <Outlet />;
}
ProtectedRoute.propTypes = { roles: PropTypes.arrayOf(PropTypes.string).isRequired };
```
### frontend/src/App.jsx

```jsx
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import HomePage from './features/home/HomePage';
import LoginRegisterPage from './features/auth/LoginRegisterPage';
import RegisterPage from './features/auth/RegisterPage';
import UnauthorizedPage from './features/auth/UnauthorizedPage';
import AdminDashboardPage from './features/dashboard/AdminDashboardPage';
import CollaboratorDashboardPage from './features/dashboard/CollaboratorDashboardPage';
import AuthProvider from './contexts/AuthProvider';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicRoute from './routes/PublicRoute';
import { ROLES } from './features/auth/roles';

function LegacyAuthRoute() {
  const [params] = useSearchParams();
  return <Navigate to={params.get('mode') === 'register' ? '/register' : '/login'} replace />;
}
export function AppRoutes() {
  return <Routes>
    <Route element={<PublicRoute />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginRegisterPage />} />
    </Route>
    <Route path="/loginregister" element={<LegacyAuthRoute />} />
    <Route element={<ProtectedRoute roles={[ROLES.ADMIN]} />}>
      <Route path="/admin-dashboard" element={<AdminDashboardPage />} />
      <Route path="/admindashboard" element={<Navigate to="/admin-dashboard" replace />} />
      <Route path="/register" element={<RegisterPage />} />
    </Route>
    <Route element={<ProtectedRoute roles={[ROLES.COLLABORATOR]} />}>
      <Route path="/collaborator-dashboard" element={<CollaboratorDashboardPage />} />
    </Route>
    <Route path="/unauthorized" element={<UnauthorizedPage />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
export default function App() {
  return <AuthProvider><BrowserRouter><AppRoutes /></BrowserRouter></AuthProvider>;
}
```
### frontend/src/features/auth/LoginRegisterPage.jsx

```jsx
import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/authContext';
import '../../styles/pages/LoginRegister.css';

export default function LoginRegisterPage() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', contraseña: '' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  // Enlaces legacy de registro apuntan ahora al alta privada.
  if (params.get('mode') === 'register') return <Navigate to="/register" replace />;
  const submit = async (event) => {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError('');
    try { await login(form); }
    catch (failure) { setError(failure.response?.data?.message || 'No fue posible iniciar sesión. Inténtalo de nuevo.'); }
    finally { setPending(false); }
  };
  return <main className="loginregister">
    <section className="iam-form" aria-labelledby="login-title">
      <h1 id="login-title">Iniciar sesión</h1>
      <form onSubmit={submit}>
        <label>Correo electrónico<input type="email" autoComplete="username" required maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
        <label>Contraseña<input type="password" autoComplete="current-password" required value={form.contraseña} onChange={(event) => setForm({ ...form, contraseña: event.target.value })} /></label>
        {error && <p role="alert">{error}</p>}
        <button className="loginregister-button" disabled={pending}>{pending ? 'Ingresando…' : 'Iniciar sesión'}</button>
      </form>
      <p>Para obtener acceso, contacta al administrador de tu estación.</p>
      <Link to="/">Volver al inicio</Link>
    </section>
  </main>;
}
```
### frontend/src/features/auth/RegisterPage.jsx

```jsx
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
```
### frontend/src/features/auth/UnauthorizedPage.jsx

```jsx
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/authContext';
import { dashboardFor } from './roles';
export default function UnauthorizedPage() {
  const { user } = useAuth();
  return <main><h1>Acceso no autorizado</h1><p>Tu rol no tiene permiso para esta página.</p>
    <Link to={user ? dashboardFor(user.role) : '/login'}>{user ? 'Ir a mi dashboard' : 'Iniciar sesión'}</Link>
  </main>;
}
```
### frontend/src/features/auth/SessionControls.jsx

```jsx
import { useState } from 'react';
import { useAuth } from '../../contexts/authContext';
export default function SessionControls() {
  const { user, logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const signOut = async () => {
    setPending(true); setError('');
    try { await logout(); }
    catch { setError('No se pudo cerrar la sesión en el servidor. Reintenta.'); }
    finally { setPending(false); }
  };
  return <section aria-label="Sesión">
    <p>{user.nombre} · {user.role} · Estación {user.station_id}</p>
    <button onClick={signOut} disabled={pending}>{pending ? 'Cerrando…' : 'Cerrar sesión'}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
```
### frontend/src/features/dashboard/AdminDashboardPage.jsx

```jsx
import { Container, Grid, Paper, Typography, Drawer, List, ListItem, ListItemText, Divider } from '@mui/material';
import { LineChart, Line, PieChart, Pie, Tooltip, Cell, ResponsiveContainer } from 'recharts';
import '../../styles/pages/AdminDashboard.css';
import { Link } from 'react-router-dom';
import SessionControls from '../auth/SessionControls';

const data = [
  { name: 'Enero', ventas: 4000 },
  { name: 'Febrero', ventas: 3000 },
  { name: 'Marzo', ventas: 5000 },
  { name: 'Abril', ventas: 7000 },
];

const pieData = [
  { name: 'Productos A', value: 2400 },
  { name: 'Productos B', value: 4567 },
  { name: 'Productos C', value: 1398 },
  { name: 'Productos D', value: 9800 },
];

function AdminDashboardPage() {
  return (
    <div className="dashboard">
      <Drawer variant="permanent" className="dashboard-drawer">
        <Typography variant="h5" className="dashboard-title">ACCOUNTING.SC</Typography>
        <Divider />
        <List>
          <ListItem>
            <ListItemText primary="Resumen" />
          </ListItem>
          <ListItem>
            <ListItemText primary="Ventas" />
          </ListItem>
          <ListItem>
            <ListItemText primary="Clientes" />
          </ListItem>
          <ListItem>
            <ListItemText primary="Reportes" />
          </ListItem>
          <ListItem>
            <ListItemText primary="Configuración" />
          </ListItem>
        </List>
      </Drawer>

      <Container maxWidth="lg" className="dashboard-container">
        <header className="dashboard-header">
          <h1>Dashboard de administrador</h1>
          <SessionControls />
          <Link to="/register">Crear usuario</Link>
          <p>Los indicadores siguientes son datos de demostración.</p>
        </header>

        <Grid container spacing={3}>
          <Grid item xs={12} sm={6} md={3}>
            <Paper className="dashboard-card">
              <Typography variant="h6">Usuarios Activos</Typography>
              <Typography variant="h4">1,234</Typography>
            </Paper>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Paper className="dashboard-card">
              <Typography variant="h6">Nuevos Clientes</Typography>
              <Typography variant="h4">567</Typography>
            </Paper>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Paper className="dashboard-card">
              <Typography variant="h6">Ingresos</Typography>
              <Typography variant="h4">$12,345</Typography>
            </Paper>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Paper className="dashboard-card">
              <Typography variant="h6">Pendientes</Typography>
              <Typography variant="h4">89</Typography>
            </Paper>
          </Grid>

          <Grid item xs={12} md={8}>
            <Paper className="dashboard-chart">
              <Typography variant="h6">Gráfico de Ventas Mensuales</Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={data}>
                  <Line type="monotone" dataKey="ventas" stroke="#3f51b5" strokeWidth={2} />
                  <Tooltip />
                </LineChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper className="dashboard-chart">
              <Typography variant="h6">Distribución de Productos</Typography>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100}>
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={['#0088FE', '#00C49F', '#FFBB28', '#FF8042'][index % 4]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12}>
            <Paper className="dashboard-activities">
              <Typography variant="h6">Actividades Recientes</Typography>
              <ul>
                <li>Usuario A realizó una compra</li>
                <li>Usuario B se registró</li>
                <li>Usuario C actualizó su perfil</li>
              </ul>
            </Paper>
          </Grid>
        </Grid>
      </Container>
    </div>
  );
}

export default AdminDashboardPage;
```
### frontend/src/features/dashboard/CollaboratorDashboardPage.jsx

```jsx
import SessionControls from '../auth/SessionControls';
export default function CollaboratorDashboardPage() {
  return <main><h1>Dashboard de colaborador</h1><SessionControls />
    <p>Tu sesión está activa. Las funciones operativas se habilitarán según los permisos de tu estación.</p>
  </main>;
}
```
### frontend/src/features/home/components/Header.jsx

```jsx
import { useNavigate, Link } from 'react-router-dom';
import '../../../styles/pages/HomeInicial.css';

const Header = () => {
  const navigate = useNavigate();

  return (
    <header className="header-inicial">
      <div className="home-inicial">
        <div className="home-container container-header">
          <p className="logo">Accounting.SC</p>
          <nav>
            <Link to="/">Inicio</Link>
            <Link to="/servicios">Servicios</Link>
            <Link to="/contactos">Contactos</Link>
            <button className="button" onClick={() => navigate('/login')}>Iniciar sesión</button>
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
```
### frontend/src/features/home/components/Hero.jsx

```jsx
import { useNavigate } from 'react-router-dom';
import '../../../styles/pages/HomeInicial.css';

const Hero = () => {
  const navigate = useNavigate();

  return (
    <section id="hero">
      <div className="home-inicial">
        <img src="/image-hero.png" alt="" style={{ width: '100%', height: '90vh', objectFit: 'cover' }} />
        <div className="home-container Hero" style={{ padding: '20px 0' }}>
          <h1>Bienvenido a <br />Accounting.SC</h1>
          <p>Tu socio confiable al alcance de tus manos</p>
          <button className="btn-hero" onClick={() => navigate('/login')}>Acceder a mi estación</button>
        </div>
      </div>
    </section>
  );
};

export default Hero;
```
### frontend/src/features/home/components/CrearCuenta.jsx

```jsx
import '../../../styles/pages/HomeInicial.css';

const CrearCuenta = () => {
  return (
    <div className="home-inicial">
      <section id="crear-cuenta">
        <div className="container-crear crear">
          <h2>Acceso para tu equipo</h2>
          <p>El administrador de tu estación crea y gestiona las cuentas de los colaboradores.</p>
        </div>
      </section>
    </div>
  );
};

export default CrearCuenta;
```
### frontend/src/styles/pages/LoginRegister.css

```css
@import url('https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,100..900;1,100..900&display=swap');

.loginregister .iam-form { width: min(92vw, 480px); padding: 28px; background: white; border-radius: 12px; }
.loginregister .iam-form form, .loginregister .iam-form label { display: flex; flex-direction: column; gap: 8px; }
.loginregister .iam-form form { gap: 16px; margin: 20px 0; }
.loginregister .iam-form input, .loginregister .iam-form select { padding: 12px; border: 1px solid #777; border-radius: 4px; font: inherit; }
.loginregister .iam-form h1 { font-size: 26px; }
.loginregister .iam-form p { margin: 12px 0; line-height: 1.4; }
.loginregister .iam-form button:disabled { opacity: .6; cursor: wait; }
.loginregister:has(.iam-form) { height: auto; min-height: 100dvh; padding: 24px 0; }

.loginregister * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
    font-family: "Montserrat", sans-serif;  
}

.loginregister {
    width: 100%;
    height: 100vh;
    display: flex;
    justify-content: center;
    align-items: center;
    background-color: #f0f4f3;
}

.loginregister-container {    
    width: 800px;
    height: 500px;
    display: flex;
    position: relative;
    background-color: white;
    border-radius: 15px;
    overflow: hidden;
    box-shadow: 0 0 10px rgb(0,0,0,0.3);
}

.loginregister-container-form {    
    width: 100%;
    overflow: hidden;
}

.loginregister-container-form form {    
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    transition: transform 0.5s ease-in;
}

.loginregister-container-form h2 {
    font-size: 30px;
    margin-bottom: 20px;
}

.loginregister-social-networks {    
    display: flex;
    gap: 12px;
    margin-bottom: 25px;    
}

.loginregister-social-networks ion-icon {
    border: 1px solid #c9cccb;
    border-radius: 6px;
    padding: 8px;
    cursor: pointer;
}

.loginregister-container-form span {
    font-size: 12px;
    margin-bottom: 15px;    
}

.loginregister-container-input {    
    width: 300px;
    height: 40px;
    margin-bottom: 10px;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 8px;
    padding: 0 15px;
    background-color: #EEEEEE;
}

.loginregister-container-input input {
    border: none;
    outline: none;
    width: 100%;
    height: 100%;
    background-color: inherit;    
}

.loginregister-container-form a {
    color: black;
    font-size: 14px;
    margin-bottom: 20px;
    margin-top: 5px;
}

.loginregister-button {
    width: 170px;
    height: 45px;
    font-size: 15px;
    border: none;
    border-radius: 5px;
    cursor: pointer;
    margin-top: 10px;
    color: #EEEEEE;
    background-color: rgb(40, 149, 149);    
}

.loginregister-button:hover {
    background-color: rgb(42, 178, 178);
}

/*Animación de formulario*/
.loginregister-sign-up {
    transform: translateX(-100%);
}

.loginregister-container.toggle .loginregister-sign-in {
    transform: translateX(100%);
}

.loginregister-container.toggle .loginregister-sign-up {
    transform: translateX(0);
}

/*welcome*/
.loginregister-container-welcome {
    position: absolute;
    width: 50%;
    height: 100%;
    display: flex;
    align-items: center;
    transform: translateX(100%);
    background-color: #3ab397;
    transition: transform 0.5s ease-in-out, border-radius 0.5s ease-in-out;
    overflow: hidden;
    border-radius: 0 50% 0 50%;
}

.loginregister-container.toggle .loginregister-container-welcome {
    transform: translateX(0);
    border-radius: 50% 0 50% 0;
    background-color: #3aa8ad;
}

.loginregister-container-welcome .loginregister-welcome {    
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    padding: 0 50px;
    color: white;
    transition: transform 0.5s ease-in-out;
}

.loginregister-welcome-sign-in {
    transform: translateX(100%);
}

.loginregister-container-welcome h3 {
    font-size: 40px;    
}

.loginregister-container-welcome p {
    font-size: 14px;
    text-align: center;
}

.loginregister-container-welcome .loginregister-button {
    border: 2px solid white;
    background-color: transparent;
}

.loginregister-container-welcome .loginregister-button:hover {
    background-color: rgb(42, 178, 178);
}

.loginregister-container.toggle .loginregister-welcome-sign-in {
    transform: translateX(0%);
}

.loginregister-container.toggle .loginregister-welcome-sign-up {
    transform: translateX(-100%);
}
```
### frontend/package.json

```json
{
  "name": "frontend",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "lint": "eslint .",
    "test": "vitest run",
    "preview": "vite preview",
    "start": "vite preview"
  },
  "dependencies": {
    "@emotion/react": "^11.13.3",
    "@emotion/styled": "^11.13.0",
    "@ionic/react": "^8.3.1",
    "@mui/material": "^6.1.7",
    "axios": "^1.7.4",
    "ionicons": "^7.4.0",
    "prop-types": "^15.8.1",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-icons": "^5.3.0",
    "react-modal": "^3.16.1",
    "react-router-dom": "^6.26.2",
    "recharts": "^2.13.3",
    "vite": "^5.4.1"
  },
  "devDependencies": {
    "@eslint/js": "^9.9.0",
    "@testing-library/jest-dom": "^6.9.1",
    "@testing-library/react": "^16.3.3",
    "@types/react": "^18.3.3",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.3",
    "@vitejs/plugin-react-swc": "^3.5.0",
    "eslint": "^9.9.0",
    "eslint-plugin-react": "^7.35.0",
    "eslint-plugin-react-hooks": "^5.1.0-rc.0",
    "eslint-plugin-react-refresh": "^0.4.9",
    "globals": "^15.9.0",
    "jsdom": "^25.0.1",
    "vitest": "^2.1.9"
  }
}
```

## 5. Verificación ejecutable

### backend/test/iam.test.js

```javascript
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
```
### frontend/vitest.config.js

```javascript
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', maxWorkers: 1, minWorkers: 1, setupFiles: ['./test/setup.js'], env: { VITE_API_URL_PROD: 'http://localhost:5000' } },
});
```
### frontend/test/setup.js

```javascript
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { clearSession } from '../src/services/sessionStore';
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
afterEach(() => { cleanup(); clearSession(); });
```
### frontend/test/iam.test.jsx

```jsx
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
```
### frontend/eslint.config.js

```javascript
import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default [
  { ignores: ['dist'] },
  {
    files: ['vite.config.js', 'vitest.config.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: { react: { version: '18.3' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react/jsx-no-target-blank': 'off',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
]
```
