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
