const loadEnv = require('../config/env');
loadEnv();

const { app } = require('./app');
const { connectDB, disconnectDB } = require('../config/database');

const DEFAULT_PORT = 5000;

const resolvePort = (rawPort = process.env.PORT) => {
  if (rawPort === undefined || rawPort === '') return DEFAULT_PORT;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT inválido: ${rawPort}`);
  }
  return port;
};

/**
 * Abre el puerto HTTP. El salto al puerto siguiente solo se permite fuera de producción:
 * en producción un puerto ocupado debe detener el arranque, no mover el servicio.
 */
const listen = (port, { allowPortFallback }) => new Promise((resolve, reject) => {
  const server = app.listen(port);

  server.once('listening', () => resolve(server));
  server.once('error', (error) => {
    if (error.code === 'EADDRINUSE' && allowPortFallback) {
      console.warn(`Puerto ${port} ocupado. Probando con el puerto ${port + 1}...`);
      resolve(listen(port + 1, { allowPortFallback }));
      return;
    }
    reject(error);
  });
});

const registerShutdown = (server) => {
  const shutdown = (signal) => {
    console.log(`${signal} recibido. Cerrando servidor...`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
};

/**
 * Arranque seguro: no se acepta tráfico HTTP hasta que MongoDB esté conectado.
 * Cualquier fallo de arranque termina el proceso con código 1.
 */
const startServer = async ({ env = process.env.NODE_ENV, port } = {}) => {
  try {
    const targetPort = port ?? resolvePort();
    await connectDB();
    const server = await listen(targetPort, { allowPortFallback: env !== 'production' });
    console.log(`Servidor corriendo en http://localhost:${server.address().port}`);
    return server;
  } catch (error) {
    console.error('No se pudo iniciar el servidor:', error.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
    return null;
  }
};

if (require.main === module) {
  startServer().then((server) => {
    if (server) registerShutdown(server);
  });
}

module.exports = { startServer, listen, resolvePort };
