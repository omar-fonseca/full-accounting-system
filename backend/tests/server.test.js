process.env.NODE_ENV = 'test';

const { EventEmitter } = require('events');

jest.mock('../config/database', () => ({
  connectDB: jest.fn(),
  disconnectDB: jest.fn()
}));

jest.mock('../src/app', () => ({
  app: { listen: jest.fn() }
}));

const { connectDB, disconnectDB } = require('../config/database');
const { app } = require('../src/app');
const { startServer, resolvePort } = require('../src/server');

const fakeServer = (port, errorCode) => {
  const server = new EventEmitter();
  server.address = () => ({ port });
  process.nextTick(() => {
    if (errorCode) {
      server.emit('error', Object.assign(new Error(errorCode), { code: errorCode }));
    } else {
      server.emit('listening');
    }
  });
  return server;
};

describe('Arranque seguro del servidor', () => {
  let exitSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    disconnectDB.mockResolvedValue();
  });

  afterEach(() => jest.restoreAllMocks());

  it('solo abre el puerto después de conectar a MongoDB', async () => {
    const order = [];
    connectDB.mockImplementation(async () => { order.push('db'); });
    app.listen.mockImplementation((port) => { order.push('listen'); return fakeServer(port); });

    const server = await startServer({ env: 'production', port: 5000 });

    expect(order).toEqual(['db', 'listen']);
    expect(server.address().port).toBe(5000);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('termina con código 1 si falta MONGODB_URI o la conexión falla', async () => {
    connectDB.mockRejectedValue(new Error('MONGODB_URI no está definida'));

    await startServer({ env: 'production', port: 5000 });

    expect(app.listen).not.toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('en producción no salta de puerto y termina con código 1', async () => {
    connectDB.mockResolvedValue();
    app.listen.mockImplementation((port) => fakeServer(port, 'EADDRINUSE'));

    await startServer({ env: 'production', port: 5000 });

    expect(app.listen).toHaveBeenCalledTimes(1);
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('fuera de producción prueba el puerto siguiente si está ocupado', async () => {
    connectDB.mockResolvedValue();
    app.listen
      .mockImplementationOnce((port) => fakeServer(port, 'EADDRINUSE'))
      .mockImplementationOnce((port) => fakeServer(port));

    const server = await startServer({ env: 'development', port: 5000 });

    expect(app.listen).toHaveBeenNthCalledWith(2, 5001);
    expect(server.address().port).toBe(5001);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '70000', '12.5'])('rechaza PORT inválido %s', (rawPort) => {
    expect(() => resolvePort(rawPort)).toThrow('PORT inválido');
  });

  it('usa el puerto 5000 por defecto', () => {
    expect(resolvePort(undefined)).toBe(5000);
  });
});
