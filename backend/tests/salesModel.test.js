const { Venta } = require('../src/models/venta');

const STATION_ID = '64b000000000000000000001';
const ORG_ID = '64c000000000000000000001';
const EMPLOYEE_ID = '64a000000000000000000001';

const item = (overrides = {}) => ({ itemType: 'PRODUCT', quantity: 2, unitPrice: 1000, total: 2000, taxRateBps: 0, taxTotal: 0, ...overrides });

const validSale = (overrides = {}) => new Venta({
  estacion: STATION_ID,
  organizacion: ORG_ID,
  employee: EMPLOYEE_ID,
  items: [item()],
  payment: { method: 'CASH' },
  subtotal: 2000,
  taxes: 0,
  total: 2000,
  status: 'COMPLETED',
  ...overrides
});

describe('Venta schema', () => {
  it('should accept a valid sale', async () => {
    await expect(validSale().validate()).resolves.toBeUndefined();
  });

  it('should accept per-item taxes that add up to sale taxes', async () => {
    const sale = validSale({
      items: [item({ taxRateBps: 1900, taxTotal: 380 })],
      taxes: 380,
      total: 2380
    });
    await expect(sale.validate()).resolves.toBeUndefined();
  });

  it('should accept fuel quantities with 3 decimals rounded to the cent', async () => {
    // 7.523 gal × $15.839,00 = $119.156,797 → 11.915.680 centavos
    const fuel = item({ itemType: 'FUEL', quantity: 7.523, unitPrice: 1583900, total: 11915680 });
    await expect(validSale({ items: [fuel], subtotal: 11915680, total: 11915680 }).validate()).resolves.toBeUndefined();
  });

  it.each([
    ['missing station', { estacion: undefined }],
    ['missing organization', { organizacion: undefined }],
    ['missing employee', { employee: undefined }],
    ['empty items', { items: [] }],
    ['zero quantity', { items: [item({ quantity: 0, total: 0 })] }],
    ['negative quantity', { items: [item({ quantity: -1, total: -1000 })] }],
    ['quantity with 4 decimals', { items: [item({ quantity: 1.0005, total: 1001 })] }],
    ['negative unit price', { items: [item({ unitPrice: -1, total: -2 })] }],
    ['fractional unit price', { items: [item({ unitPrice: 1000.5, total: 2001 })] }],
    ['fractional item total', { items: [item({ total: 2000.4 })] }],
    ['fractional subtotal', { subtotal: 2000.5, total: 2000.5 }],
    ['invalid item type', { items: [item({ itemType: 'SERVICE' })] }],
    ['invalid payment method', { payment: { method: 'BITCOIN' } }],
    ['empty payment method', { payment: { method: '' } }],
    ['null payment method', { payment: { method: null } }],
    ['invalid status', { status: 'REFUNDED' }],
    ['empty status', { status: '' }],
    ['null status', { status: null }],
    ['inconsistent item total', { items: [item({ total: 1999 })] }],
    ['inconsistent item tax', { items: [item({ taxRateBps: 1900, taxTotal: 1 })], taxes: 1, total: 2001 }],
    ['inconsistent subtotal', { subtotal: 1999, total: 1999 }],
    ['inconsistent taxes', { taxes: 5, total: 2005 }],
    ['inconsistent total', { total: 2001 }],
    ['invalid currency', { currency: 'USD' }]
  ])('should reject %s', async (_caseName, overrides) => {
    await expect(validSale(overrides).validate()).rejects.toMatchObject({ name: 'ValidationError' });
  });

  it.each(['CASH', 'CARD', 'TRANSFER', 'OTHER'])('should accept payment method %s', async (method) => {
    await expect(validSale({ payment: { method } }).validate()).resolves.toBeUndefined();
  });

  it.each(['PENDING', 'COMPLETED', 'CANCELLED'])('should accept status %s', async (status) => {
    await expect(validSale({ status }).validate()).resolves.toBeUndefined();
  });

  it('should not allow changing the station of an existing sale', () => {
    const sale = validSale();
    sale.isNew = false;
    sale.estacion = '64b000000000000000000002';
    expect(String(sale.estacion)).toBe(STATION_ID);
  });
});
