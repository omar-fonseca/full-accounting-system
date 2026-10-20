/**
 * Gestión de usuarios aislada por estación.
 * Toda operación parte de la membresía del actor (req.membership) y solo alcanza
 * a usuarios con membresía en esa misma estación.
 */

const mongoose = require('mongoose');
const { Usuario, ESTADOS } = require('../models/usuario');
const { Membresia, MEMBRESIA_ESTADOS } = require('../models/membresia');
const { canManageRole } = require('../models/roles');
const { AppError } = require('../middlewares/errorMiddleware');

const notFound = () => new AppError('Usuario no encontrado', 404);

const findMembershipInStation = async (userId, stationId) => {
  if (!mongoose.isValidObjectId(userId)) throw notFound();
  const membership = await Membresia.findOne({
    usuario: userId,
    estacion: stationId,
    estado: { $ne: MEMBRESIA_ESTADOS.REVOKED }
  });
  if (!membership) throw notFound();
  return membership;
};

const assertCanManage = (actor, targetRole) => {
  if (!canManageRole(actor.role, targetRole)) {
    throw new AppError('No tienes permisos para gestionar usuarios con este rol', 403);
  }
};

const withRole = (user, membership) => ({ ...user.toJSON(), role: membership.rol, membershipStatus: membership.estado });

const getMember = async (actor, userId) => {
  const membership = await findMembershipInStation(userId, actor.stationId);
  const user = await Usuario.findById(userId);
  if (!user) throw notFound();
  return withRole(user, membership);
};

/**
 * Crea un usuario dentro de la estación del actor, o vincula uno existente.
 * A un usuario existente nunca se le cambia la contraseña desde aquí.
 */
const createMember = async (actor, { nombre, email, password, role }) => {
  assertCanManage(actor, role);

  const normalizedEmail = email.toLowerCase().trim();
  let user = await Usuario.findOne({ email: normalizedEmail });

  if (user) {
    const existing = await Membresia.findOne({ usuario: user._id, estacion: actor.stationId });
    if (existing && existing.estado !== MEMBRESIA_ESTADOS.REVOKED) {
      throw new AppError('El usuario ya pertenece a esta estación', 409);
    }
    if (existing) {
      existing.rol = role;
      existing.estado = MEMBRESIA_ESTADOS.ACTIVE;
      existing.revocadaPor = null;
      existing.revocadaAt = null;
      await existing.save();
      return withRole(user, existing);
    }
  } else {
    if (!password) throw new AppError('La contraseña es obligatoria para un usuario nuevo', 400);
    user = await Usuario.create({
      nombre: nombre.trim(),
      email: normalizedEmail,
      password,
      estado: ESTADOS.ACTIVE
    });
  }

  const membership = await Membresia.create({
    usuario: user._id,
    estacion: actor.stationId,
    organizacion: actor.organizationId,
    rol: role,
    creadaPor: actor.userId
  });

  return withRole(user, membership);
};

/**
 * Cambiar email o contraseña afecta la cuenta en todas sus estaciones; solo se permite
 * si el usuario no tiene membresías activas fuera de la organización del actor.
 */
const updateMember = async (actor, userId, { nombre, email, password, role }) => {
  const membership = await findMembershipInStation(userId, actor.stationId);
  assertCanManage(actor, membership.rol);

  const user = await Usuario.findById(userId);
  if (!user) throw notFound();

  if (email || password) {
    const foreignMembership = await Membresia.exists({
      usuario: user._id,
      organizacion: { $ne: actor.organizationId },
      estado: { $ne: MEMBRESIA_ESTADOS.REVOKED }
    });
    if (foreignMembership) {
      throw new AppError('Este usuario pertenece a otra organización; solo él puede cambiar su email o contraseña', 403);
    }
  }

  if (role && role !== membership.rol) {
    assertCanManage(actor, role);
    if (String(user._id) === String(actor.userId)) {
      throw new AppError('No puedes cambiar tu propio rol', 403);
    }
    membership.rol = role;
    await membership.save();
  }

  if (nombre) user.nombre = nombre.trim();
  if (email) user.email = email.toLowerCase().trim();
  if (password) user.password = password;
  await user.save();

  return withRole(user, membership);
};

/**
 * Revoca el acceso a la estación. La cuenta global no se borra porque
 * el usuario puede pertenecer a otras estaciones.
 */
const revokeMember = async (actor, userId) => {
  const membership = await findMembershipInStation(userId, actor.stationId);
  assertCanManage(actor, membership.rol);

  if (String(membership.usuario) === String(actor.userId)) {
    throw new AppError('No puedes revocar tu propio acceso', 403);
  }

  membership.estado = MEMBRESIA_ESTADOS.REVOKED;
  membership.revocadaPor = actor.userId;
  membership.revocadaAt = new Date();
  await membership.save();
};

module.exports = {
  getMember,
  createMember,
  updateMember,
  revokeMember
};
