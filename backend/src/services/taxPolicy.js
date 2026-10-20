const { SALE_ITEM_TYPES } = require('../models/venta');

/**
 * Tasas de impuesto por tipo de ítem, en puntos básicos (1900 = 19 %), aplicadas
 * sobre precios sin impuesto. Por defecto son 0: las tasas reales dependen del
 * producto y de la normativa vigente, y deben configurarse explícitamente
 * hasta que exista un catálogo de productos con su tratamiento tributario.
 */
const RATE_ENV_BY_ITEM_TYPE = Object.freeze({
  [SALE_ITEM_TYPES.PRODUCT]: 'SALES_TAX_RATE_BPS_PRODUCT',
  [SALE_ITEM_TYPES.FUEL]: 'SALES_TAX_RATE_BPS_FUEL'
});

const parseRate = (envName, rawValue) => {
  if (rawValue === undefined || rawValue === '') return 0;
  const rate = Number(rawValue);
  if (!Number.isInteger(rate) || rate < 0 || rate > 10000) {
    throw new Error(`${envName} debe ser un entero entre 0 y 10000 (puntos básicos)`);
  }
  return rate;
};

const getTaxRateBps = (itemType, env = process.env) => {
  const envName = RATE_ENV_BY_ITEM_TYPE[itemType];
  if (!envName) throw new Error(`Tipo de ítem sin política tributaria: ${itemType}`);
  return parseRate(envName, env[envName]);
};

module.exports = {
  getTaxRateBps,
  RATE_ENV_BY_ITEM_TYPE
};
