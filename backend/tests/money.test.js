const { lineTotal, applyRate, sum, isValidQuantity, isMinorUnits } = require('../src/utils/money');

describe('money — aritmética en centavos enteros', () => {
  it.each([
    [2, 1000, 2000],
    [7.523, 1583900, 11915680],
    [0.001, 1, 0],
    [0.5, 1, 1],
    [1.005, 100, 101],
    [3, 33333, 99999]
  ])('lineTotal(%p, %p) = %p', (quantity, unitPrice, expected) => {
    expect(lineTotal(quantity, unitPrice)).toBe(expected);
  });

  it('no arrastra errores de punto flotante (0.1 + 0.2)', () => {
    expect(sum([lineTotal(0.1, 100), lineTotal(0.2, 100)])).toBe(30);
  });

  it.each([
    [2000, 1900, 380],
    [1, 1900, 0],
    [3, 1900, 1],
    [10000, 0, 0],
    [12345, 10000, 12345]
  ])('applyRate(%p, %p bps) = %p', (amount, bps, expected) => {
    expect(applyRate(amount, bps)).toBe(expected);
  });

  it.each([0, -1, 1.0001, Number.NaN, Infinity, '2'])('rechaza la cantidad %p', (quantity) => {
    expect(isValidQuantity(quantity)).toBe(false);
  });

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1, '100'])('rechaza el importe %p', (amount) => {
    expect(isMinorUnits(amount)).toBe(false);
  });

  it('rechaza resultados fuera del rango seguro', () => {
    expect(() => lineTotal(1000000, Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });

  it('rechaza precios no enteros', () => {
    expect(() => lineTotal(1, 10.5)).toThrow(RangeError);
  });
});
