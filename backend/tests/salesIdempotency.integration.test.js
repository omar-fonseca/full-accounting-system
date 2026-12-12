const http = require('node:http');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

jest.mock('../src/models/usuario', () => {
  const actual = jest.requireActual('../src/models/usuario');
  return { ...actual, Usuario: { findById: jest.fn() } };
});
jest.mock('../src/services/membershipService', () => ({
  resolveMembership: jest.fn(), STATION_HEADER: 'x-station-id'
}));

const { app } = require('../src/app');
const { Venta } = require('../src/models/venta');
const { Usuario } = require('../src/models/usuario');
const { resolveMembership } = require('../src/services/membershipService');
const { generateAccessToken } = require('../config/jwt');
const suite = process.env.SALES_TEST_MONGO_URI ? describe : describe.skip;
const { Usuario: RealUsuario } = jest.requireActual('../src/models/usuario');

suite('Venta idempotente con MongoDB real y respuesta perdida', () => {
  let server;
  let origin;
  let database;
  const station = '64b000000000000000000001';
  const org = '64c000000000000000000001';
  const user = '64a000000000000000000001';
  const payload = { items: [{ itemType: 'PRODUCT', quantity: 2, unitPrice: 1000 }],
    payment: { method: 'CASH' } };
  let loseResponse = false;
  let denied = false;

  const send = (key, body = payload, stationId = station) => fetch(origin + '/sales', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${generateAccessToken(user)}`,
      'X-Station-Id': stationId, 'Idempotency-Key': key },
    body: JSON.stringify(body)
  });

  beforeAll(async () => {
    database = 'kore_sales_test_' + randomUUID().replaceAll('-', '');
    // NODE-7832: Jest limita import() dinámico. El adaptador oficial conserva
    // el handshake real del driver dentro de su entorno de pruebas.
    await mongoose.connect(process.env.SALES_TEST_MONGO_URI, {
      dbName: database, runtimeAdapters: { os: require('node:os') }
    });
    await Venta.init();
    Usuario.findById.mockImplementation(() => ({
      select: async () => ({ _id: user, estado: 'ACTIVE' })
    }));
    resolveMembership.mockImplementation(async (_user, requested) => denied ? null : ({
      stationId: requested || station, organizationId: org, role: 'OPERARIO'
    }));
    server = http.createServer((req, res) => {
      if (loseResponse) {
        loseResponse = false;
        // El controlador termina la respuesta después de guardar. Corta el transporte
        // en ese instante para simular que el cliente pierde la confirmación.
        res.end = () => { res.destroy(); return res; };
      }
      app(req, res);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    // Solo la base aleatoria creada por esta suite.
    if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  test('respuesta perdida, reenvío y concurrencia conservan una venta y un importe', async () => {
    const key = randomUUID();
    loseResponse = true;
    await expect(send(key)).rejects.toThrow();
    const saved = await Venta.findOne({ estacion: station });
    expect(saved.total).toBe(2000);
    const replies = await Promise.all(Array.from({ length: 8 }, () => send(key)));
    const sales = await Promise.all(replies.map(async (response) => {
      expect(response.status).toBe(201);
      return (await response.json()).data.sale;
    }));
    expect(sales.every((sale) => sale._id === String(saved._id))).toBe(true);
    expect(await Venta.countDocuments({ estacion: station })).toBe(1);
    expect((await Venta.find({ estacion: station })).reduce((total, sale) => total + sale.total, 0)).toBe(2000);
    const conflict = await send(key, { ...payload, payment: { method: 'CARD' } });
    expect(conflict.status).toBe(409);
    denied = true;
    expect((await send(key)).status).toBe(403);
    denied = false;
  });

  test('dos primeras solicitudes concurrentes y nuevas operaciones conservan su identidad', async () => {
    const key = randomUUID();
    const replies = await Promise.all(Array.from({ length: 8 }, () => send(key)));
    const ids = await Promise.all(replies.map(async (response) => {
      expect(response.status).toBe(201);
      return (await response.json()).data.sale._id;
    }));
    expect(new Set(ids).size).toBe(1);
    const uppercase = await send(key.toUpperCase());
    expect((await uppercase.json()).data.sale._id).toBe(ids[0]);
    const next = await send(randomUUID());
    expect((await next.json()).data.sale._id).not.toBe(ids[0]);
    const other = await send(key, payload, '64b000000000000000000002');
    expect((await other.json()).data.sale._id).not.toBe(ids[0]);
    expect(await Venta.countDocuments({ estacion: '64b000000000000000000002' })).toBe(1);
  });

  test('lee una identidad anterior con hash bcrypt5 y conserva su acceso al guardar el nombre', async () => {
    const id = new mongoose.Types.ObjectId();
    const legacyHash = "$2b$04$sJUfJEzTxFPkxmv.MeiF0.S9wEKp71.QBRFbCDsP6AbXAAmywg3qa";
    await RealUsuario.collection.insertOne({
      _id: id, nombre: 'Anterior', email: 'anterior@example.com',
      password: legacyHash, estado: 'ACTIVE'
    });
    const user = await RealUsuario.findById(id);
    expect(await user.comparePassword('kore-compatibility-sample-only')).toBe(true);
    user.nombre = 'Nombre nuevo';
    await user.save();
    expect((await RealUsuario.findById(id)).password).toBe(legacyHash);
  });

  test('el modelo real conserva el hash al editar el nombre y autentica la contraseña anterior', async () => {
    const created = await RealUsuario.create({
      nombre: 'Compatibilidad', email: 'compatibilidad@example.com',
      password: 'clave-sintetica-de-prueba', estado: 'ACTIVE'
    });
    const originalHash = created.password;
    created.nombre = 'Nombre actualizado';
    await created.save();
    const loaded = await RealUsuario.findById(created._id);
    expect(loaded.password).toBe(originalHash);
    expect(await loaded.comparePassword('clave-sintetica-de-prueba')).toBe(true);
    expect(await loaded.comparePassword('incorrecta')).toBe(false);
  });

  test('ventas históricas se leen y una creación sin clave falla antes de persistir', async () => {
    const { buildSale } = require('../src/services/salesService');
    const old = await Venta.create(buildSale(payload, { stationId: station, organizationId: org, userId: user }));
    expect((await Venta.findOne({ _id: old._id, estacion: station })).total).toBe(2000);
    expect((await send('')).status).toBe(400);
  });
});
