const salesService = require('../services/salesService');
const { sendSuccess } = require('../utils/response');

const tenantContext = (req) => ({
  stationId: req.stationId,
  organizationId: req.organizationId,
  userId: req.user._id
});

exports.createSale = async (req, res, next) => {
  try {
    const sale = await salesService.createSale(req.body, tenantContext(req), req.get('Idempotency-Key'));
    return sendSuccess(res, 201, 'Venta creada exitosamente', { sale });
  } catch (error) {
    next(error);
  }
};

exports.listSales = async (req, res, next) => {
  try {
    const sales = await salesService.listSales(req.query, tenantContext(req));
    return sendSuccess(res, 200, 'Ventas cargadas correctamente', { sales });
  } catch (error) {
    next(error);
  }
};

exports.getSale = async (req, res, next) => {
  try {
    const sale = await salesService.getSaleById(req.params.id, tenantContext(req));
    return sendSuccess(res, 200, 'Venta cargada correctamente', { sale });
  } catch (error) {
    next(error);
  }
};
