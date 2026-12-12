const mongoose = require('mongoose');
const { ROLE_LIST } = require('./roles');

const MEMBRESIA_ESTADOS = Object.freeze({
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  REVOKED: 'REVOKED'
});

const membresiaSchema = new mongoose.Schema({
  usuario: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true,
    immutable: true
  },
  estacion: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Estacion',
    required: true,
    immutable: true
  },
  // Copia de estacion.organizacion para consultas por organización sin join.
  organizacion: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organizacion',
    required: true,
    immutable: true
  },
  rol: {
    type: String,
    enum: ROLE_LIST,
    required: [true, 'El rol de la membresía es obligatorio']
  },
  estado: {
    type: String,
    enum: Object.values(MEMBRESIA_ESTADOS),
    default: MEMBRESIA_ESTADOS.ACTIVE,
    required: true
  },
  creadaPor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    default: null
  },
  revocadaPor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    default: null
  },
  revocadaAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true,
  versionKey: false
});

membresiaSchema.index({ usuario: 1, estacion: 1 }, { unique: true });
membresiaSchema.index({ estacion: 1, estado: 1 });

const Membresia = mongoose.model('Membresia', membresiaSchema);

module.exports = {
  Membresia,
  MEMBRESIA_ESTADOS
};
