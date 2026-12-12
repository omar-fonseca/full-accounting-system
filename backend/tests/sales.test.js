process.env.NODE_ENV = 'test';

jest.mock('../src/models/venta', () => {
  const actual = jest.requireActual('../src/models/venta');
  return {
    ...actual,
    Venta: Object.assign(jest.fn((data) => new actual.Venta(data)), { create: jest.fn(), find: jest.fn(), findOne: jest.fn() })
  };
});

jest.mock('../src/models/usuario', () => {
  const actual = jest.requireActual('../src/models/usuario');
  return {
    ...actual,
    Usuario: { findById: jest.fn() }
  };
});

jest.mock('../src/services/membershipService', () => {
  const actual = jest.requireActual('../src/services/membershipService');
  return { ...actual, resolveMembership: jest.fn() };
});

const request = require('supertest');
const { app } = require('../src/app');
const { generateAccessToken } = require('../config/jwt');
const { Venta } = require('../src/models/venta');
const { Usuario } = require('../src/models/usuario');
const { resolveMembership } = require('../src/services/membershipService');

const STATION_ID = '64b000000000000000000001';
const OTHER_STATION_ID = '64b000000000000000000002';
const ORG_ID = '64c000000000000000000001';
const SALE_ID = '64d000000000000000000001';

const users = {
  ADMIN: '64a000000000000000000001',
  PROPIETARIO: '64a000000000000000000002',
  OPERARIO: '64a000000000000000000003',
  CONTADOR: '64a000000000000000000004',
  SIN_MEMBRESIA: '64a000000000000000000005'
};

const tokenFor = (key) => generateAccessToken(users[key]);
const roleOf = (userId) => Object.keys(users).find((key) => users[key] === String(userId));

const validPayload = {
  items: [{ itemType: 'PRODUCT', quantity: 2, unitPrice: 1000, total: 999 }],
  payment: { method: 'CASH' },
  subtotal: 999,
  taxes: 5,
  total: 1,
  status: 'CANCELLED',
  employee: users.ADMIN
};

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.SALES_TAX_RATE_BPS_PRODUCT;
  delete process.env.SALES_TAX_RATE_BPS_FUEL;
  Usuario.findById.mockImplementation((userId) => ({
    select: jest.fn().mockResolvedValue({ _id: userId, estado: 'ACTIVE' })
  }));
  resolveMembership.mockImplementation(async (userId) => {
    const role = roleOf(userId);
    if (!role || role === 'SIN_MEMBRESIA') return null;
    return { membershipId: `m-${role}`, stationId: STATION_ID, organizationId: ORG_ID, role };
  });
  Venta.create.mockImplementation(async (sale) => ({ _id: SALE_ID, ...sale }));
  Venta.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([]) });
  Venta.findOne.mockImplementation((filter) => filter.employee
    ? { select: jest.fn().mockResolvedValue(null) } : Promise.resolve(null));
});

describe('Sales HTTP API — autorización', () => {
  it('should reject unauthenticated requests', async () => {
    await request(app).get('/sales').expect(401);
  });

  it.each(['ADMIN', 'PROPIETARIO', 'OPERARIO', 'CONTADOR'])('should allow GET /sales for %s', async (role) => {
    await request(app).get('/sales').set('Authorization', `Bearer ${tokenFor(role)}`).expect(200);
  });

  it('should reject a user without an active membership in the station', async () => {
    await request(app).get('/sales').set('Authorization', `Bearer ${tokenFor('SIN_MEMBRESIA')}`).expect(403);
    expect(Venta.find).not.toHaveBeenCalled();
  });

  it('should not allow CONTADOR to create sales', async () => {
    await request(app).post('/sales').set('Idempotency-Key', '550e8400-e29b-41d4-a716-446655440000').set('Authorization', `Bearer ${tokenFor('CONTADOR')}`).send(validPayload).expect(403);
    expect(Venta.create).not.toHaveBeenCalled();
  });

  it('should forward the X-Station-Id header to the membership check', async () => {
    await request(app).get('/sales').set('Authorization', `Bearer ${tokenFor('ADMIN')}`).set('X-Station-Id', STATION_ID).expect(200);
    expect(resolveMembership).toHaveBeenCalledWith(users.ADMIN, STATION_ID);
  });

  it('should deny access when requesting a station without membership', async () => {
    resolveMembership.mockResolvedValue(null);
    await request(app).get('/sales').set('Authorization', `Bearer ${tokenFor('ADMIN')}`).set('X-Station-Id', OTHER_STATION_ID).expect(403);
    expect(Venta.find).not.toHaveBeenCalled();
  });
});

describe('Sales HTTP API — creación cero-confianza', () => {
  it('should create a sale with server-side totals, employee, station and status', async () => {
    const response = await request(app).post('/sales').set('Idempotency-Key', '550e8400-e29b-41d4-a716-446655440000').set('Authorization', `Bearer ${tokenFor('OPERARIO')}`).send(validPayload).expect(201);

    expect(response.body.data.sale).toMatchObject({
      subtotal: 2000,
      taxes: 0,
      total: 2000,
      status: 'COMPLETED',
      estacion: STATION_ID,
      organizacion: ORG_ID,
      employee: users.OPERARIO
    });
    expect(response.body.data.sale.items[0]).toMatchObject({ total: 2000, taxRateBps: 0, taxTotal: 0 });
    expect(Venta.create).toHaveBeenCalledTimes(1);
  });

  it('should ignore a station sent in the body', async () => {
    await request(app).post('/sales').set('Idempotency-Key', '550e8400-e29b-41d4-a716-446655440000').set('Authorization', `Bearer ${tokenFor('ADMIN')}`).send({ ...validPayload, estacion: OTHER_STATION_ID }).expect(201);
    expect(Venta.create.mock.calls[0][0].estacion).toBe(STATION_ID);
  });

  it.each([
    ['empty items', { ...validPayload, items: [] }],
    ['invalid quantity', { ...validPayload, items: [{ ...validPayload.items[0], quantity: 0 }] }],
    ['quantity as string', { ...validPayload, items: [{ ...validPayload.items[0], quantity: '2' }] }],
    ['quantity with 4 decimals', { ...validPayload, items: [{ ...validPayload.items[0], quantity: 1.0001 }] }],
    ['negative price', { ...validPayload, items: [{ ...validPayload.items[0], unitPrice: -1 }] }],
    ['fractional price (pesos instead of cents)', { ...validPayload, items: [{ ...validPayload.items[0], unitPrice: 10.5 }] }],
    ['invalid item type', { ...validPayload, items: [{ ...validPayload.items[0], itemType: 'SERVICE' }] }],
    ['invalid payment', { ...validPayload, payment: { method: 'BITCOIN' } }],
    ['invalid shift id', { ...validPayload, shift: 'turno-1' }]
  ])('should return HTTP 400 for %s', async (_caseName, body) => {
    await request(app).post('/sales').set('Idempotency-Key', '550e8400-e29b-41d4-a716-446655440000').set('Authorization', `Bearer ${tokenFor('ADMIN')}`).send(body).expect(400);
    expect(Venta.create).not.toHaveBeenCalled();
  });
});

describe('Sales HTTP API — consultas aisladas por estación', () => {
  it('should return a sale by id scoped to the station', async () => {
    Venta.findOne.mockResolvedValue({ _id: SALE_ID, total: 2500 });
    const response = await request(app).get(`/sales/${SALE_ID}`).set('Authorization', `Bearer ${tokenFor('ADMIN')}`).expect(200);
    expect(response.body.data.sale).toMatchObject({ _id: SALE_ID, total: 2500 });
    expect(Venta.findOne).toHaveBeenCalledWith({ _id: SALE_ID, estacion: STATION_ID });
  });

  it('should return 404 when a sale does not exist in the station', async () => {
    await request(app).get(`/sales/${SALE_ID}`).set('Authorization', `Bearer ${tokenFor('ADMIN')}`).expect(404);
  });

  it('should return 404 for a malformed sale id', async () => {
    await request(app).get('/sales/missing').set('Authorization', `Bearer ${tokenFor('ADMIN')}`).expect(404);
  });

  it('should pass supported filters to the query together with the station', async () => {
    const sort = jest.fn().mockResolvedValue([]);
    Venta.find.mockReturnValue({ sort });
    await request(app).get('/sales?date=2026-09-03&employee=507f1f77bcf86cd799439011&shift=507f1f77bcf86cd799439012&payment=CASH').set('Authorization', `Bearer ${tokenFor('ADMIN')}`).expect(200);
    const query = Venta.find.mock.calls[0][0];
    expect(query.estacion).toBe(STATION_ID);
    expect(query['payment.method']).toBe('CASH');
    expect(query.employee).toBe('507f1f77bcf86cd799439011');
    expect(query.shift).toBe('507f1f77bcf86cd799439012');
    expect(query.soldAt).toBeDefined();
  });

  it.each([
    ['invalid date', 'date=not-a-date'],
    ['invalid employee', 'employee=juan'],
    ['invalid payment', 'payment=BITCOIN']
  ])('should reject %s filter with HTTP 400', async (_name, queryString) => {
    await request(app).get(`/sales?${queryString}`).set('Authorization', `Bearer ${tokenFor('ADMIN')}`).expect(400);
    expect(Venta.find).not.toHaveBeenCalled();
  });
});
