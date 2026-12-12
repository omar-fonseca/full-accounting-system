const mongoose = require('mongoose');
const { tenantScope } = require('./plugins/tenantScope');
const { isMinorUnits, isValidQuantity, lineTotal, applyRate, sum } = require('../utils/money');

const SALE_ITEM_TYPES = {
  PRODUCT: 'PRODUCT',
  FUEL: 'FUEL'
};

const PAYMENT_METHODS = {
  CASH: 'CASH',
  CARD: 'CARD',
  TRANSFER: 'TRANSFER',
  OTHER: 'OTHER'
};

const SALE_STATUSES = {
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
};

const CURRENCIES = {
  COP: 'COP'
};

// Todos los importes son enteros en centavos de la moneda de la venta.
const minorUnits = (label) => ({
  type: Number,
  required: true,
  validate: {
    validator: isMinorUnits,
    message: `${label} debe ser un entero no negativo en centavos`
  }
});

const saleItemSchema = new mongoose.Schema({
  itemType: {
    type: String,
    enum: Object.values(SALE_ITEM_TYPES),
    required: true
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Producto',
    default: null
  },
  fuelType: {
    type: String,
    trim: true,
    default: null
  },
  quantity: {
    type: Number,
    required: true,
    validate: {
      validator: isValidQuantity,
      message: 'La cantidad debe ser mayor que cero y tener máximo 3 decimales'
    }
  },
  unitPrice: minorUnits('El precio unitario'),
  volume: {
    type: Number,
    min: [0, 'El volumen no puede ser negativo'],
    default: null
  },
  pump: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Surtidor',
    default: null
  },
  nozzle: {
    type: String,
    trim: true,
    default: null
  },
  total: {
    ...minorUnits('El total del ítem'),
    validate: [
      { validator: isMinorUnits, message: 'El total del ítem debe ser un entero no negativo en centavos' },
      {
        validator: function(total) {
          return isValidQuantity(this.quantity) && isMinorUnits(this.unitPrice) && total === lineTotal(this.quantity, this.unitPrice);
        },
        message: 'El total del ítem no coincide con cantidad por precio unitario'
      }
    ]
  },
  taxRateBps: {
    type: Number,
    required: true,
    default: 0,
    validate: {
      validator: (value) => Number.isInteger(value) && value >= 0 && value <= 10000,
      message: 'La tasa de impuesto debe ser un entero entre 0 y 10000 puntos básicos'
    }
  },
  taxTotal: {
    ...minorUnits('El impuesto del ítem'),
    validate: [
      { validator: isMinorUnits, message: 'El impuesto del ítem debe ser un entero no negativo en centavos' },
      {
        validator: function(taxTotal) {
          return isMinorUnits(this.total) && Number.isInteger(this.taxRateBps) && taxTotal === applyRate(this.total, this.taxRateBps);
        },
        message: 'El impuesto del ítem no coincide con su tasa'
      }
    ]
  }
}, { _id: false });

const paymentSchema = new mongoose.Schema({
  method: {
    type: String,
    enum: Object.values(PAYMENT_METHODS),
    required: true
  },
  reference: {
    type: String,
    trim: true,
    maxlength: [120, 'La referencia de pago no puede exceder 120 caracteres'],
    default: null
  }
}, { _id: false });

const saleSchema = new mongoose.Schema({
  estacion: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Estacion',
    required: [true, 'La venta debe pertenecer a una estación'],
    immutable: true
  },
  organizacion: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organizacion',
    required: [true, 'La venta debe pertenecer a una organización'],
    immutable: true
  },
  operationHash: { type: String, immutable: true, select: false },
  requestHash: { type: String, immutable: true, select: false },
  soldAt: {
    type: Date,
    required: true,
    default: Date.now,
    immutable: true
  },
  currency: {
    type: String,
    enum: Object.values(CURRENCIES),
    default: CURRENCIES.COP,
    required: true
  },
  items: {
    type: [saleItemSchema],
    required: true,
    validate: {
      validator: (items) => Array.isArray(items) && items.length > 0,
      message: 'La venta debe contener al menos un ítem'
    }
  },
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: [true, 'La venta debe registrar el empleado que la realizó'],
    immutable: true
  },
  shift: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Turno',
    default: null
  },
  payment: {
    type: paymentSchema,
    required: true
  },
  subtotal: minorUnits('El subtotal'),
  taxes: minorUnits('Los impuestos'),
  total: {
    ...minorUnits('El total'),
    validate: [
      { validator: isMinorUnits, message: 'El total debe ser un entero no negativo en centavos' },
      {
        validator: function(total) {
          return isMinorUnits(this.subtotal) && isMinorUnits(this.taxes) && total === this.subtotal + this.taxes;
        },
        message: 'El total no coincide con subtotal más impuestos'
      }
    ]
  },
  status: {
    type: String,
    enum: Object.values(SALE_STATUSES),
    required: true,
    default: SALE_STATUSES.COMPLETED
  }
}, {
  timestamps: true,
  versionKey: false
});

const allItemsHave = (items, field) => items.every((item) => isMinorUnits(item[field]));

saleSchema.path('subtotal').validate({
  validator: function(subtotal) {
    return allItemsHave(this.items, 'total') && subtotal === sum(this.items.map((item) => item.total));
  },
  message: 'El subtotal no coincide con la suma de los ítems'
});

saleSchema.path('taxes').validate({
  validator: function(taxes) {
    return allItemsHave(this.items, 'taxTotal') && taxes === sum(this.items.map((item) => item.taxTotal));
  },
  message: 'Los impuestos no coinciden con la suma de los impuestos de los ítems'
});

saleSchema.index({ estacion: 1, soldAt: -1 });
saleSchema.index({ estacion: 1, employee: 1, soldAt: -1 });
saleSchema.index({ estacion: 1, shift: 1 });

saleSchema.plugin(tenantScope, { field: 'estacion' });

const Venta = mongoose.model('Venta', saleSchema);

module.exports = {
  Venta,
  SALE_ITEM_TYPES,
  PAYMENT_METHODS,
  SALE_STATUSES,
  CURRENCIES
};
