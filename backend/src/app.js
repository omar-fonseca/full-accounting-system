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
