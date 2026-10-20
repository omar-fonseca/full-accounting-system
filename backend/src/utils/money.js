/**
 * Aritmética monetaria en enteros.
 * Los importes son centavos de COP (enteros). Las cantidades admiten hasta 3 decimales
 * (galones, litros, unidades) y se escalan a milésimas para operar sin punto flotante.
 */

const QUANTITY_SCALE = 1000n;
const BASIS_POINTS_SCALE = 10000n;
const MAX_QUANTITY_DECIMALS = 3;

const isMinorUnits = (value) => Number.isSafeInteger(value) && value >= 0;

const hasAtMostDecimals = (value, decimals) => {
  const scaled = value * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
};

const isValidQuantity = (value) => (
  typeof value === 'number'
  && Number.isFinite(value)
  && value > 0
  && hasAtMostDecimals(value, MAX_QUANTITY_DECIMALS)
);

const toSafeNumber = (bigintValue) => {
  if (bigintValue > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('El importe excede el máximo representable');
  }
  return Number(bigintValue);
};

// Redondeo half-up para valores no negativos: floor(n / d + 1/2).
const divideRoundHalfUp = (numerator, denominator) => (numerator * 2n + denominator) / (2n * denominator);

/**
 * Total de una línea: cantidad × precio unitario, redondeado al centavo.
 */
const lineTotal = (quantity, unitPrice) => {
  if (!isValidQuantity(quantity)) throw new RangeError(`Cantidad inválida: ${quantity}`);
  if (!isMinorUnits(unitPrice)) throw new RangeError(`Precio unitario inválido: ${unitPrice}`);

  const quantityMilli = BigInt(Math.round(quantity * Number(QUANTITY_SCALE)));
  return toSafeNumber(divideRoundHalfUp(quantityMilli * BigInt(unitPrice), QUANTITY_SCALE));
};

/**
 * Aplica una tasa expresada en puntos básicos (1900 = 19 %) a un importe en centavos.
 */
const applyRate = (amount, basisPoints) => {
  if (!isMinorUnits(amount)) throw new RangeError(`Importe inválido: ${amount}`);
  if (!Number.isInteger(basisPoints) || basisPoints < 0) throw new RangeError(`Tasa inválida: ${basisPoints}`);
  return toSafeNumber(divideRoundHalfUp(BigInt(amount) * BigInt(basisPoints), BASIS_POINTS_SCALE));
};

const sum = (amounts) => toSafeNumber(amounts.reduce((total, amount) => total + BigInt(amount), 0n));

module.exports = {
  MAX_QUANTITY_DECIMALS,
  isMinorUnits,
  isValidQuantity,
  lineTotal,
  applyRate,
  sum
};
