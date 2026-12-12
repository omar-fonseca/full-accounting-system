const mongoose = require('mongoose');

const ORGANIZACION_ESTADOS = Object.freeze({
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED'
});

const organizacionSchema = new mongoose.Schema({
  nombre: {
    type: String,
    required: [true, 'El nombre de la organización es obligatorio'],
    trim: true,
    maxlength: [150, 'El nombre no puede exceder 150 caracteres']
  },
  nit: {
    type: String,
    trim: true,
    default: undefined
  },
  estado: {
    type: String,
    enum: Object.values(ORGANIZACION_ESTADOS),
    default: ORGANIZACION_ESTADOS.ACTIVE,
    required: true
  }
}, {
  timestamps: true,
  versionKey: false
});

organizacionSchema.index({ nit: 1 }, { unique: true, sparse: true });

const Organizacion = mongoose.model('Organizacion', organizacionSchema);

module.exports = {
  Organizacion,
  ORGANIZACION_ESTADOS
};
