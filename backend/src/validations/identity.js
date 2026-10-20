const { HttpError } = require('../utils/http');
const { ROLES } = require('../constants/roles');
const invalid = () => { throw new HttpError(400, 'INVALID_INPUT', 'Revisa los campos enviados.'); };
function bodyFields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !allowed.includes(key))) invalid();
  return body;
}
function email(value) {
  if (typeof value !== 'string' || value.length > 254) invalid();
  const normalized = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) invalid();
  return normalized;
}
function password(value, newPassword = false) {
  if (typeof value !== 'string' || !value.length || Buffer.byteLength(value, 'utf8') > 72 || (newPassword && value.length < 12)) invalid();
  return value;
}
function name(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 100) invalid();
  return value.trim();
}
function loginInput(body) {
  bodyFields(body, ['email', 'contraseña']);
  return { email: email(body.email), contraseña: password(body.contraseña) };
}
function registrationInput(body) {
  bodyFields(body, ['nombre', 'email', 'contraseña', 'role']);
  const role = body.role ?? ROLES.COLLABORATOR;
  if (!Object.values(ROLES).includes(role)) invalid();
  return { nombre: name(body.nombre), email: email(body.email), contraseña: password(body.contraseña, true), role };
}
function updateInput(body) {
  bodyFields(body, ['nombre', 'email', 'contraseña', 'contraseñaActual']);
  const result = {};
  if (body.nombre !== undefined) result.nombre = name(body.nombre);
  if (body.email !== undefined) result.email = email(body.email);
  if (body.contraseña !== undefined) result.contraseña = password(body.contraseña, true);
  if (!Object.keys(result).length) invalid();
  if (body.contraseñaActual !== undefined) result.contraseñaActual = password(body.contraseñaActual);
  return result;
}
function userId(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) invalid();
  return value.toLowerCase();
}
module.exports = { loginInput, registrationInput, updateInput, userId };
