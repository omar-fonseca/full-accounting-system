/**
 * Middlewares de autenticación y autorización multi-tenant.
 * authenticate identifica al usuario; authorize resuelve su Membresía activa
 * en la estación solicitada y valida el rol que tiene en ella.
 */

const { verifyAccessToken } = require('../../config/jwt');
const { Usuario, ESTADOS } = require('../models/usuario');
const { STATION_HEADER, resolveMembership } = require('../services/membershipService');

const deny = (res, status, message) => res.status(status).json({ success: false, message });

const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    const token = header && header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null;

    if (!token) {
      return deny(res, 401, 'No se proporcionó token de autenticación');
    }

    const decoded = verifyAccessToken(token);
    const user = await Usuario.findById(decoded.userId).select('-password -refreshToken');

    if (!user) {
      return deny(res, 401, 'Token inválido - usuario no encontrado');
    }

    if (user.estado === ESTADOS.DELETED) {
      return deny(res, 401, 'Cuenta eliminada');
    }

    if (user.estado === ESTADOS.SUSPENDED) {
      return deny(res, 403, 'Cuenta suspendida');
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return deny(res, 401, 'Token inválido');
    }

    if (error.name === 'TokenExpiredError') {
      return deny(res, 401, 'Token expirado');
    }

    return deny(res, 500, 'Error en el servidor');
  }
};

/**
 * Exige una Membresía activa en la estación indicada por la cabecera X-Station-Id
 * y, si se indican roles, que el rol de esa membresía esté entre ellos.
 * Deja el contexto de tenant en req.membership, req.stationId y req.role.
 */
const authorize = (...roles) => async (req, res, next) => {
  if (!req.user) {
    return deny(res, 401, 'No autenticado');
  }

  try {
    const membership = await resolveMembership(req.user._id, req.get(STATION_HEADER));

    if (!membership) {
      return deny(res, 403, 'No tienes acceso a esta estación');
    }

    if (roles.length > 0 && !roles.includes(membership.role)) {
      return deny(res, 403, 'No tienes permisos para acceder a este recurso');
    }

    req.membership = membership;
    req.stationId = membership.stationId;
    req.organizationId = membership.organizationId;
    req.role = membership.role;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  authenticate,
  authorize
};
