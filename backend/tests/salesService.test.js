jest.mock('../src/models/venta', () => {
  const actual = jest.requireActual('../src/models/venta');
  return { ...actual, Venta: { create: jest.fn(), find: jest.fn(), findOne: jest.fn() } };
});

const { Venta } = require('../src/models/venta');
const { createSale, listSales, getSaleById, buildSale } = require('../src/services/salesService');

const STATION_ID = '64b000000000000000000001';
const OTHER_STATION_ID = '64b000000000000000000002';
const ORG_ID = '64c000000000000000000001';
const USER_ID = '64a000000000000000000001';
const context = { stationId: STATION_ID, organizationId: ORG_ID, userId: USER_ID };

const payload = {
  items: [
    { itemType: 'PRODUCT', quantity: 2, unitPrice: 1000, total: 999 },
    { itemType: 'FUEL', quantity: 7.523, unitPrice: 1583900, total: 1 }
  ],
  payment: { method: 'CASH', reference: 'R-1', hacked: true },
  subtotal: 999,
  taxes: 5,
  total: 1,
  status: 'CANCELLED',
  employee: '64a0000000000000000000ff',
  estacion: OTHER_STATION_ID,
  organizacion: 'otra',
  soldAt: '2020-01-01T00:00:00.000Z'
};

describe('salesService — saneamiento del payload', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.SALES_TAX_RATE_BPS_PRODUCT;
    delete process.env.SALES_TAX_RATE_BPS_FUEL;
  });

  afterAll(() => { process.env = originalEnv; });

  it('calcula totales en centavos enteros e ignora los totales del cliente', () => {
    const sale = buildSale(payload, context);

    expect(sale.items.map((item) => item.total)).toEqual([2000, 11915680]);
    expect(sale.subtotal).toBe(11917680);
    expect(sale.taxes).toBe(0);
    expect(sale.total).toBe(11917680);
    sale.items.forEach((item) => expect(Number.isInteger(item.total)).toBe(true));
  });

  it('inyecta estación, organización y empleado desde el contexto, no desde el cliente', () => {
    const sale = buildSale(payload, context);

    expect(sale.estacion).toBe(STATION_ID);
    expect(sale.organizacion).toBe(ORG_ID);
    expect(sale.employee).toBe(USER_ID);
  });

  it('fuerza el estado inicial COMPLETED y la fecha del servidor', () => {
    const before = Date.now();
    const sale = buildSale(payload, context);

    expect(sale.status).toBe('COMPLETED');
    expect(sale.soldAt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('descarta campos no permitidos en el pago', () => {
    expect(buildSale(payload, context).payment).toEqual({ method: 'CASH', reference: 'R-1' });
  });

  it('calcula impuestos por ítem con la tasa configurada en el servidor', () => {
    process.env.SALES_TAX_RATE_BPS_PRODUCT = '1900';
    const sale = buildSale({ ...payload, items: [payload.items[0]] }, context);

    expect(sale.items[0]).toMatchObject({ taxRateBps: 1900, taxTotal: 380 });
    expect(sale.taxes).toBe(380);
    expect(sale.total).toBe(2380);
  });

  it('rechaza una tasa de impuesto mal configurada', () => {
    process.env.SALES_TAX_RATE_BPS_PRODUCT = '19%';
    expect(() => buildSale(payload, context)).toThrow('SALES_TAX_RATE_BPS_PRODUCT');
  });

  it.each(['CASH', 'CARD', 'TRANSFER', 'OTHER'])('conserva el método de pago %s', (method) => {
    expect(buildSale({ ...payload, payment: { method } }, context).payment.method).toBe(method);
  });

  it('persiste la venta saneada', async () => {
    Venta.create.mockImplementation(async (sale) => sale);
    const sale = await createSale(payload, context);
    expect(Venta.create).toHaveBeenCalledWith(expect.objectContaining({ estacion: STATION_ID, status: 'COMPLETED' }));
    expect(sale.total).toBe(11917680);
  });

  it('falla si no hay contexto de estación', () => {
    expect(() => buildSale(payload, {})).toThrow('Contexto de estación requerido');
  });
});

describe('salesService — aislamiento por estación', () => {
  beforeEach(() => jest.clearAllMocks());

  it('listSales siempre filtra por la estación del contexto', async () => {
    Venta.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([]) });

    await listSales({ estacion: OTHER_STATION_ID, payment: 'CASH' }, context);

    expect(Venta.find).toHaveBeenCalledWith(expect.objectContaining({ estacion: STATION_ID, 'payment.method': 'CASH' }));
  });

  it('getSaleById busca por id y estación', async () => {
    Venta.findOne.mockResolvedValue({ _id: 'x' });
    const saleId = '64d000000000000000000001';

    await getSaleById(saleId, context);

    expect(Venta.findOne).toHaveBeenCalledWith({ _id: saleId, estacion: STATION_ID });
  });

  it('getSaleById responde 404 si la venta es de otra estación', async () => {
    Venta.findOne.mockResolvedValue(null);
    await expect(getSaleById('64d000000000000000000001', context)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('getSaleById responde 404 ante un id inválido sin consultar', async () => {
    await expect(getSaleById('no-es-id', context)).rejects.toMatchObject({ statusCode: 404 });
    expect(Venta.findOne).not.toHaveBeenCalled();
  });

  it('listSales falla si no hay contexto de estación', async () => {
    await expect(listSales({}, undefined)).rejects.toThrow('Contexto de estación requerido');
    expect(Venta.find).not.toHaveBeenCalled();
  });
});
