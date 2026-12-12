process.env.NODE_ENV = 'test';

jest.mock('../src/models/usuario', () => {
  const actual = jest.requireActual('../src/models/usuario');
  return { ...actual, Usuario: { findById: jest.fn() } };
});

jest.mock('../src/services/membershipService', () => {
  const actual = jest.requireActual('../src/services/membershipService');
  return { ...actual, resolveMembership: jest.fn(), listActiveMemberships: jest.fn() };
});

jest.mock('../src/services/usuarioService', () => ({
  getMember: jest.fn(),
  createMember: jest.fn(),
  updateMember: jest.fn(),
  revokeMember: jest.fn()
}));

const jwt = require('jsonwebtoken');
const request = require('supertest');
const { app } = require('../src/app');
const { generateAccessToken, generateRefreshToken } = require('../config/jwt');
const { Usuario } = require('../src/models/usuario');
const { resolveMembership, listActiveMemberships } = require('../src/services/membershipService');
const usuarioService = require('../src/services/usuarioService');

const USER_ID = '64a000000000000000000001';
const TARGET_ID = '64a000000000000000000002';
const STATION_ID = '64b000000000000000000001';
const bearer = (token = generateAccessToken(USER_ID)) => `Bearer ${token}`;

const mockUser = (overrides = {}) => {
  const user = { _id: USER_ID, nombre: 'Ana', email: 'ana@kore.co', estado: 'ACTIVE', ...overrides };
  Usuario.findById.mockImplementation(() => ({
    select: jest.fn().mockResolvedValue({ ...user, toJSON: () => user })
  }));
};

const mockMembership = (role) => {
  resolveMembership.mockResolvedValue({ membershipId: 'm-1', stationId: STATION_ID, organizationId: 'org-1', role });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser();
  resolveMembership.mockResolvedValue(null);
  listActiveMemberships.mockResolvedValue([]);
});

describe('Auth API', () => {
  it('should return 400 for invalid login payload', async () => {
    const response = await request(app)
      .post('/auth/login')
      .send({ email: 'not-an-email', password: '' });

    expect(response.status).toBe(400);
  });

  it('should return 401 for protected route without token', async () => {
    const response = await request(app)
      .get('/auth/me');

    expect(response.status).toBe(401);
  });

  it('should not expose a public registration endpoint', async () => {
    await request(app)
      .post('/auth/register')
      .send({ nombre: 'X', email: 'x@x.co', password: '12345678', role: 'ADMIN' })
      .expect(404);
  });

  it('should reject a refresh token used as access token', async () => {
    await request(app).get('/auth/me').set('Authorization', bearer(generateRefreshToken(USER_ID))).expect(401);
  });

  it('should reject legacy tokens without type claim', async () => {
    const legacy = jwt.sign({ userId: USER_ID, role: 'ADMIN' }, process.env.JWT_SECRET);
    await request(app).get('/auth/me').set('Authorization', bearer(legacy)).expect(401);
  });

  it('should reject tokens signed with another secret', async () => {
    const forged = jwt.sign({ userId: USER_ID, type: 'access' }, 'process.env.JWT_SECRET');
    await request(app).get('/auth/me').set('Authorization', bearer(forged)).expect(401);
  });

  it('should reject suspended accounts', async () => {
    mockUser({ estado: 'SUSPENDED' });
    await request(app).get('/auth/me').set('Authorization', bearer()).expect(403);
  });

  it('should return the user with active memberships and without legacy role or secrets', async () => {
    const memberships = [{ membershipId: 'm-1', stationId: STATION_ID, stationName: 'Centro', organizationId: 'org-1', role: 'PROPIETARIO' }];
    listActiveMemberships.mockResolvedValue(memberships);
    Usuario.findById.mockImplementation(() => ({
      select: jest.fn().mockResolvedValue({
        _id: USER_ID,
        estado: 'ACTIVE',
        toJSON: () => ({ _id: USER_ID, nombre: 'Ana', email: 'ana@kore.co' })
      })
    }));

    const response = await request(app).get('/auth/me').set('Authorization', bearer()).expect(200);

    expect(response.body.data.memberships).toEqual(memberships);
    expect(response.body.data.user).not.toHaveProperty('password');
    expect(response.body.data.user).not.toHaveProperty('role');
  });
});

describe('Gestión de usuarios por estación', () => {
  const newMember = { nombre: 'Luis', email: 'luis@kore.co', password: 'segura123', role: 'OPERARIO' };

  it.each(['OPERARIO', 'CONTADOR'])('should forbid %s from managing users', async (role) => {
    mockMembership(role);
    await request(app).post('/auth/usuarios').set('Authorization', bearer()).send(newMember).expect(403);
    expect(usuarioService.createMember).not.toHaveBeenCalled();
  });

  it('should forbid users without membership in the station', async () => {
    await request(app).get(`/auth/usuario/${TARGET_ID}`).set('Authorization', bearer()).set('X-Station-Id', STATION_ID).expect(403);
    expect(usuarioService.getMember).not.toHaveBeenCalled();
  });

  it('should reject roles outside the standard set', async () => {
    mockMembership('PROPIETARIO');
    await request(app).post('/auth/usuarios').set('Authorization', bearer()).send({ ...newMember, role: 'CLIENTE' }).expect(400);
    expect(usuarioService.createMember).not.toHaveBeenCalled();
  });

  it('should create a member scoped to the actor station', async () => {
    mockMembership('ADMIN');
    usuarioService.createMember.mockResolvedValue({ _id: TARGET_ID, role: 'OPERARIO' });

    await request(app).post('/auth/usuarios').set('Authorization', bearer()).set('X-Station-Id', STATION_ID).send(newMember).expect(201);

    expect(resolveMembership).toHaveBeenCalledWith(USER_ID, STATION_ID);
    expect(usuarioService.createMember).toHaveBeenCalledWith(
      { userId: USER_ID, stationId: STATION_ID, organizationId: 'org-1', role: 'ADMIN' },
      expect.objectContaining({ email: 'luis@kore.co', role: 'OPERARIO' })
    );
  });

  it('should reject an invalid user id', async () => {
    mockMembership('ADMIN');
    await request(app).get('/auth/usuario/not-an-id').set('Authorization', bearer()).expect(400);
  });

  it('should revoke membership instead of deleting the account', async () => {
    mockMembership('PROPIETARIO');
    usuarioService.revokeMember.mockResolvedValue();
    await request(app).delete(`/auth/usuario/${TARGET_ID}`).set('Authorization', bearer()).expect(200);
    expect(usuarioService.revokeMember).toHaveBeenCalledWith(expect.objectContaining({ stationId: STATION_ID }), TARGET_ID);
  });
});
