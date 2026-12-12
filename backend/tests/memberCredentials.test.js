process.env.NODE_ENV = 'test';

jest.mock('../src/models/usuario', () => {
  const actual = jest.requireActual('../src/models/usuario');
  return { ...actual, Usuario: { findById: jest.fn(), findOne: jest.fn(), create: jest.fn() } };
});
jest.mock('../src/models/membresia', () => {
  const actual = jest.requireActual('../src/models/membresia');
  return { ...actual, Membresia: { findOne: jest.fn(), exists: jest.fn(), create: jest.fn() } };
});
jest.mock('../src/services/membershipService', () => {
  const actual = jest.requireActual('../src/services/membershipService');
  return { ...actual, resolveMembership: jest.fn() };
});

const request = require('supertest');
const { app } = require('../src/app');
const { Usuario } = require('../src/models/usuario');
const { Membresia } = require('../src/models/membresia');
const { resolveMembership } = require('../src/services/membershipService');
const { generateAccessToken } = require('../config/jwt');

const ACTOR = '64a000000000000000000001';
const TARGET = '64a000000000000000000002';
const STATION = '64b000000000000000000001';
const OTHER_STATION = '64b000000000000000000002';
const ORG = '64c000000000000000000001';
const OTHER_ORG = '64c000000000000000000002';
let user;
let member;
let role;

const update = (body, station = STATION, target = TARGET) => request(app)
  .put('/auth/usuario/' + target)
  .set('Authorization', 'Bearer ' + generateAccessToken(ACTOR))
  .set('X-Station-Id', station).send(body);

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  role = 'ADMIN';
  user = { _id: TARGET, estado: 'ACTIVE', nombre: 'Luis', email: 'luis@kore.co',
    password: 'hash-original', refreshToken: 'sesion-original', save: jest.fn(),
    toJSON: () => ({ _id: TARGET, nombre: user.nombre, email: user.email }) };
  member = { usuario: TARGET, estacion: STATION, organizacion: ORG,
    rol: 'OPERARIO', estado: 'ACTIVE', save: jest.fn() };
  Usuario.findById.mockImplementation((id) => String(id) === ACTOR
    ? { select: async () => ({ _id: ACTOR, estado: 'ACTIVE' }) } : Promise.resolve(user));
  resolveMembership.mockImplementation(async (_id, station) => ({
    stationId: station, organizationId: station === OTHER_STATION ? OTHER_ORG : ORG, role
  }));
  Membresia.findOne.mockImplementation(async (filter) =>
    filter.estacion === member.estacion ? member : null);
  Membresia.exists.mockResolvedValue(null);
});

afterEach(() => jest.restoreAllMocks());

describe('PUT de miembros con controlador y servicio reales', () => {
  test.each(['ADMIN', 'PROPIETARIO'])('%s no puede cambiar credenciales de otra persona en la misma estación', async (actorRole) => {
    role = actorRole;
    for (const body of [
      { email: 'nuevo@kore.co' }, { password: 'nueva12345' },
      { email: 'nuevo@kore.co', password: 'nueva12345', nombre: 'Cambiar', role: 'CONTADOR' }
    ]) {
      await update(body).expect(403);
      expect(user.save).not.toHaveBeenCalled();
      expect(member.save).not.toHaveBeenCalled();
      expect(user.email).toBe('luis@kore.co');
      expect(user.password).toBe('hash-original');
      expect(user.refreshToken).toBe('sesion-original');
      expect(user.nombre).toBe('Luis');
      expect(member.rol).toBe('OPERARIO');
    }
  });

  test.each([ORG, OTHER_ORG])('un usuario compartido con la organización %s conserva sus credenciales globales', async (organization) => {
    // Una membresía adicional nunca concede al gestor control sobre la identidad.
    Membresia.exists.mockResolvedValue({ organizacion: organization, estacion: OTHER_STATION });
    await update({ password: 'nueva12345' }).expect(403);
    expect(Membresia.exists).not.toHaveBeenCalled();
    expect(user.save).not.toHaveBeenCalled();
  });

  test.each([ORG, OTHER_ORG])('objetivo exclusivo de otra estación en %s devuelve 404 sin escrituras', async (organization) => {
    member.estacion = OTHER_STATION;
    member.organizacion = organization;
    await update({ email: 'nuevo@kore.co' }).expect(404);
    expect(user.save).not.toHaveBeenCalled();
    expect(member.save).not.toHaveBeenCalled();
  });

  test('una estación ajena sin membresía se deniega antes de acceder al objetivo', async () => {
    resolveMembership.mockResolvedValue(null);
    await update({ password: 'nueva12345' }, OTHER_STATION).expect(403);
    expect(Membresia.findOne).not.toHaveBeenCalled();
  });

  test('el gestor usa un flujo personal para cambiar sus propias credenciales', async () => {
    role = 'PROPIETARIO';
    member.usuario = ACTOR;
    member.rol = 'PROPIETARIO';
    await update({ password: 'nueva12345' }, STATION, ACTOR).expect(403);
    expect(member.save).not.toHaveBeenCalled();
  });

  test.each(['OPERARIO', 'CONTADOR'])('%s carece de permiso de gestión', async (actorRole) => {
    role = actorRole;
    await update({ email: 'nuevo@kore.co' }).expect(403);
    expect(Membresia.findOne).not.toHaveBeenCalled();
  });

  test('sin autenticación se rechaza la modificación', async () => {
    await request(app).put('/auth/usuario/' + TARGET).send({ password: 'nueva12345' }).expect(401);
    expect(Membresia.findOne).not.toHaveBeenCalled();
  });

  test('conserva la actualización permitida de nombre y rol', async () => {
    const result = await update({ nombre: 'Luis P', role: 'CONTADOR' }).expect(200);
    expect(user.nombre).toBe('Luis P');
    expect(member.rol).toBe('CONTADOR');
    expect(user.save).toHaveBeenCalledTimes(1);
    expect(member.save).toHaveBeenCalledTimes(1);
    expect(result.body.data.user.role).toBe('CONTADOR');
    expect(result.body.data.user).not.toHaveProperty('password');
  });
});
