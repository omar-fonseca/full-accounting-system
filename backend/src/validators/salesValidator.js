const { body, query, header, validationResult } = require('express-validator');
const { PAYMENT_METHODS, SALE_ITEM_TYPES } = require('../models/venta');
const { isValidQuantity } = require('../utils/money');

const MAX_ITEMS = 200;
const MAX_UNIT_PRICE_CENTS = 100000000000; // 1.000 millones de COP por unidad
const MAX_QUANTITY = 1000000;

/**
 * Solo se validan los campos que el cliente puede aportar. Totales, impuestos,
 * estado, empleado, estación y fecha los calcula el servidor y se ignoran si llegan.
 * Los importes se reciben en centavos de COP (enteros).
 */
const validateSale = [
  header('Idempotency-Key').isUUID(4).withMessage('Idempotency-Key debe ser un UUID v4'),
  body('items').isArray({ min: 1, max: MAX_ITEMS }).withMessage(`La venta debe contener entre 1 y ${MAX_ITEMS} ítems`),
  body('items.*.itemType').isIn(Object.values(SALE_ITEM_TYPES)).withMessage('El tipo de ítem no es válido'),
  body('items.*.product').optional({ values: 'falsy' }).isMongoId().withMessage('El producto debe ser un ID válido'),
  body('items.*.fuelType').optional({ values: 'falsy' }).isString().trim().withMessage('El tipo de combustible debe ser texto'),
  body('items.*.quantity')
    .custom((value) => typeof value === 'number' && isValidQuantity(value) && value <= MAX_QUANTITY)
    .withMessage('La cantidad debe ser un número mayor que cero con máximo 3 decimales'),
  body('items.*.unitPrice')
    .custom((value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_UNIT_PRICE_CENTS)
    .withMessage('El precio unitario debe ser un entero no negativo en centavos'),
  body('items.*.volume').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('El volumen no puede ser negativo'),
  body('items.*.pump').optional({ values: 'falsy' }).isMongoId().withMessage('El surtidor debe ser un ID válido'),
  body('items.*.nozzle').optional({ values: 'falsy' }).isString().trim().withMessage('La boquilla debe ser texto'),
  body('shift').optional({ values: 'falsy' }).isMongoId().withMessage('El turno debe ser un ID válido'),
  body('payment').isObject().withMessage('El pago es obligatorio'),
  body('payment.method').isIn(Object.values(PAYMENT_METHODS)).withMessage('El método de pago no es válido'),
  body('payment.reference').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }).withMessage('La referencia de pago no es válida')
];

const validateSaleFilters = [
  query('date').optional().isISO8601().withMessage('La fecha de filtro no es válida'),
  query('employee').optional().isMongoId().withMessage('El empleado debe ser un ID válido'),
  query('shift').optional().isMongoId().withMessage('El turno debe ser un ID válido'),
  query('payment').optional().isIn(Object.values(PAYMENT_METHODS)).withMessage('El método de pago no es válido')
];

const handleSaleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Datos de venta inválidos',
      errors: errors.array().map((error) => ({ field: error.path, message: error.msg }))
    });
  }
  next();
};

module.exports = {
  validateSale,
  validateSaleFilters,
  handleSaleValidationErrors
};
