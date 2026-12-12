const mongoose = require('mongoose');
const { createHash } = require('node:crypto');
const { Venta, SALE_STATUSES } = require('../models/venta');
const { AppError } = require('../middlewares/errorMiddleware');
const { lineTotal, applyRate, sum } = require('../utils/money');
const { getTaxRateBps } = require('./taxPolicy');

/**
 * Todas las operaciones reciben el contexto de tenant resuelto por authorize()
 * ({ stationId, organizationId, userId }) y nunca lo toman del cliente.
 */
const stationFilter = (context) => {
  if (!context || !mongoose.isValidObjectId(context.stationId)) {
    throw new AppError('Contexto de estación requerido', 500, false);
  }
  return { estacion: context.stationId };
};

const ITEM_FIELDS = ['itemType', 'product', 'fuelType', 'quantity', 'unitPrice', 'volume', 'pump', 'nozzle'];

const pick = (source, fields) => fields.reduce((result, field) => {
  if (source[field] !== undefined) result[field] = source[field];
  return result;
}, {});

/**
 * Construye la venta solo con campos permitidos. Totales, impuestos, estado,
 * empleado, estación y fecha los fija el servidor; los valores del cliente se ignoran.
 */
const buildSale = (payload, context) => {
  const items = payload.items.map((rawItem) => {
    const item = pick(rawItem, ITEM_FIELDS);
    const total = lineTotal(Number(item.quantity), Number(item.unitPrice));
    const taxRateBps = getTaxRateBps(item.itemType);
    return {
      ...item,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      total,
      taxRateBps,
      taxTotal: applyRate(total, taxRateBps)
    };
  });

  const subtotal = sum(items.map((item) => item.total));
  const taxes = sum(items.map((item) => item.taxTotal));

  return {
    ...stationFilter(context),
    organizacion: context.organizationId,
    employee: context.userId,
    soldAt: new Date(),
    items,
    shift: payload.shift || null,
    payment: pick(payload.payment || {}, ['method', 'reference']),
    subtotal,
    taxes,
    total: subtotal + taxes,
    status: SALE_STATUSES.COMPLETED
  };
};

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// El orden de campos del documento casteado estabiliza defaults y tipos equivalentes.
// Las tasas y fechas del servidor pueden cambiar después del primer intento.
const requestHashFor = (saleData) => {
  const normalized = new Venta(saleData).toObject();
  return hash({
    items: normalized.items.map((item) => pick(item, ITEM_FIELDS)),
    payment: normalized.payment,
    shift: normalized.shift
  });
};

const createSale = async (payload, context, idempotencyKey) => {
  const saleData = buildSale(payload, context);
  // Conserva la firma de los llamadores internos anteriores. HTTP exige una clave.
  if (!idempotencyKey) return Venta.create(saleData);

  const operationHash = hash([
    'sale-v1', String(context.organizationId), String(context.stationId),
    String(context.userId), idempotencyKey.toLowerCase()
  ]);
  const requestHash = requestHashFor(saleData);
  // _id posee unicidad desde la creación de la colección, incluso con autoIndex desactivado.
  const id = operationHash.slice(0, 24);
  const filter = { _id: id, ...stationFilter(context),
    organizacion: context.organizationId, employee: context.userId };
  const replay = (existing) => {
    if (existing.operationHash !== operationHash || existing.requestHash !== requestHash) {
      throw new AppError('La clave de operación ya fue utilizada con otros datos', 409);
    }
    return existing;
  };
  const existing = await Venta.findOne(filter).select('+operationHash +requestHash');
  if (existing) return replay(existing);
  try {
    return await Venta.create({ ...saleData, _id: id, operationHash, requestHash });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const winner = await Venta.findOne(filter).select('+operationHash +requestHash');
    if (!winner) throw error;
    return replay(winner);
  }
};

const listSales = async (filters = {}, context) => {
  const query = stationFilter(context);

  if (filters.payment) query['payment.method'] = String(filters.payment);
  if (filters.employee) query.employee = String(filters.employee);
  if (filters.shift) query.shift = String(filters.shift);
  if (filters.date) {
    const start = new Date(filters.date);
    if (Number.isNaN(start.getTime())) throw new AppError('La fecha de filtro no es válida', 400);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    query.soldAt = { $gte: start, $lt: end };
  }

  return Venta.find(query).sort({ soldAt: -1 });
};

const getSaleById = async (saleId, context) => {
  if (!mongoose.isValidObjectId(saleId)) throw new AppError('Venta no encontrada', 404);
  const sale = await Venta.findOne({ _id: saleId, ...stationFilter(context) });
  if (!sale) throw new AppError('Venta no encontrada', 404);
  return sale;
};

module.exports = {
  createSale,
  listSales,
  getSaleById,
  buildSale
};
