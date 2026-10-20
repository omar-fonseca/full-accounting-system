const mongoose = require('mongoose');
const { ROLES, STATION_PATTERN } = require('../constants/roles');
const usuarioSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254 },
  contraseña: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: Object.values(ROLES) },
  station_id: { type: String, required: true, match: STATION_PATTERN },
  active: { type: Boolean, default: true, required: true },
  tokenVersion: { type: Number, default: 0, min: 0, select: false },
}, { timestamps: true, optimisticConcurrency: true });
function stripSecrets(_document, value) {
  delete value.contraseña; delete value.tokenVersion; delete value.__v;
  return value;
}
usuarioSchema.set('toJSON', { transform: stripSecrets });
usuarioSchema.set('toObject', { transform: stripSecrets });
module.exports = mongoose.model('Usuario', usuarioSchema);
