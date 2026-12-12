const mongoose = require('mongoose');

const ESTACION_ESTADOS = Object.freeze({
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE'
});

const estacionSchema = new mongoose.Schema({
  organizacion: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organizacion',
    required: [true, 'La estación debe pertenecer a una organización'],
    immutable: true
  },
  nombre: {
    type: String,
    required: [true, 'El nombre de la estación es obligatorio'],
    trim: true,
    maxlength: [150, 'El nombre no puede exceder 150 caracteres']
  },
  codigoSicom: {
    type: String,
    trim: true,
    default: undefined
  },
  ciudad: {
    type: String,
    trim: true,
    default: null
  },
  direccion: {
    type: String,
    trim: true,
    default: null
  },
  estado: {
    type: String,
    enum: Object.values(ESTACION_ESTADOS),
    default: ESTACION_ESTADOS.ACTIVE,
    required: true
  }
}, {
  timestamps: true,
  versionKey: false
});

estacionSchema.index({ organizacion: 1, nombre: 1 }, { unique: true });
estacionSchema.index({ codigoSicom: 1 }, { unique: true, sparse: true });

const Estacion = mongoose.model('Estacion', estacionSchema);

module.exports = {
  Estacion,
  ESTACION_ESTADOS
};
