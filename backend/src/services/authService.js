/**
 * Servicio de autenticación
 * Contiene la lógica de negocio para login y gestión de tokens.
 * No existe registro público: los usuarios se crean dentro de una estación
 * por un ADMIN o PROPIETARIO (ver usuarioService.createMember).
 */

const { Usuario, ESTADOS } = require('../models/usuario');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../../config/jwt');
const { AppError } = require('../middlewares/errorMiddleware');
const { listActiveMemberships } = require('./membershipService');

/**
 * Inicia sesión con credenciales
 * @param {string} email - Email del usuario
 * @param {string} password - Contraseña del usuario
 * @returns {object} Usuario autenticado, sus membresías activas y tokens
 */
const login = async (email, password) => {
  if (!email || !password) {
    throw new AppError('Email y contraseña son requeridos', 400);
  }

  const normalizedEmail = email.toLowerCase().trim();
  const user = await Usuario.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    throw new AppError('Credenciales inválidas', 401);
  }

  if (user.estado === ESTADOS.SUSPENDED) {
    throw new AppError('Tu cuenta está suspendida. Contacta al administrador.', 403);
  }

  if (user.estado === ESTADOS.DELETED) {
    throw new AppError('Tu cuenta ha sido eliminada.', 403);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Credenciales inválidas', 401);
  }

  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  user.refreshToken = refreshToken;
  user.lastLoginAt = new Date();
  if (process.env.NODE_ENV !== 'production') {
    user.isEmailVerified = true;
  }
  await user.save({ validateBeforeSave: false });

  const memberships = await listActiveMemberships(user._id);

  return {
    user: user.toJSON(),
    memberships,
    accessToken,
    refreshToken
  };
};

/**
 * Cierra la sesión del usuario
 * @param {string} userId - ID del usuario
 */
const logout = async (userId) => {
  await Usuario.findByIdAndUpdate(userId, {
    refreshToken: null
  });
};

/**
 * Refresca el token de acceso
 * @param {string} refreshToken - Token de refresh
 * @returns {object} Nuevo token de acceso
 */
const refreshToken = async (refreshToken) => {
  if (!refreshToken) {
    throw new AppError('No se proporcionó refresh token', 401);
  }

  const decoded = verifyRefreshToken(refreshToken);
  const user = await Usuario.findById(decoded.userId).select('+refreshToken');

  if (!user) {
    throw new AppError('Usuario no encontrado', 401);
  }

  if (user.estado !== ESTADOS.ACTIVE && user.estado !== ESTADOS.PENDING) {
    throw new AppError('Cuenta no disponible', 403);
  }

  if (!user.refreshToken || user.refreshToken !== refreshToken) {
    throw new AppError('Refresh token inválido', 401);
  }

  const newAccessToken = generateAccessToken(user._id);
  const newRefreshToken = generateRefreshToken(user._id);

  user.refreshToken = newRefreshToken;
  await user.save({ validateBeforeSave: false });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken
  };
};

/**
 * Obtiene el usuario actual
 * @param {string} userId - ID del usuario
 * @returns {object} Usuario y sus membresías activas
 */
const getMe = async (userId) => {
  const user = await Usuario.findById(userId).select('-password -refreshToken');

  if (!user) {
    throw new AppError('Usuario no encontrado', 404);
  }

  const memberships = await listActiveMemberships(user._id);
  return { user: user.toJSON(), memberships };
};

module.exports = {
  login,
  logout,
  refreshToken,
  getMe
};
