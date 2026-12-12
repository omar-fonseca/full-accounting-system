const mongoose = require('mongoose');
const { Membresia, MEMBRESIA_ESTADOS } = require('../models/membresia');
const { Estacion, ESTACION_ESTADOS } = require('../models/estacion');
const { Organizacion, ORGANIZACION_ESTADOS } = require('../models/organizacion');
const { AppError } = require('../middlewares/errorMiddleware');

const STATION_HEADER = 'x-station-id';

const toContext = (membership, station) => ({
  membershipId: String(membership._id),
  stationId: String(station._id),
  stationName: station.nombre,
  organizationId: String(station.organizacion),
  role: membership.rol
});

/**
 * Una membresía solo es válida si la estación y su organización siguen activas
 * y la membresía apunta a la misma organización que la estación.
 */
const loadActiveStation = async (membership) => {
  const station = await Estacion.findOne({ _id: membership.estacion, estado: ESTACION_ESTADOS.ACTIVE }).lean();
  if (!station || String(station.organizacion) !== String(membership.organizacion)) return null;

  const organizationActive = await Organizacion.exists({ _id: station.organizacion, estado: ORGANIZACION_ESTADOS.ACTIVE });
  return organizationActive ? station : null;
};

/**
 * Resuelve la membresía activa del usuario para la estación solicitada.
 * Sin estación explícita solo se admite el caso inequívoco de una única membresía activa.
 * Devuelve null si el usuario no tiene acceso; nunca revela si la estación existe.
 */
const resolveMembership = async (userId, requestedStationId) => {
  let membership;

  if (requestedStationId) {
    if (!mongoose.isValidObjectId(requestedStationId)) {
      throw new AppError('El identificador de estación no es válido', 400);
    }
    membership = await Membresia.findOne({
      usuario: userId,
      estacion: requestedStationId,
      estado: MEMBRESIA_ESTADOS.ACTIVE
    }).lean();
  } else {
    const memberships = await Membresia.find({ usuario: userId, estado: MEMBRESIA_ESTADOS.ACTIVE }).limit(2).lean();
    if (memberships.length > 1) {
      throw new AppError('Debes indicar la estación en la cabecera X-Station-Id', 400);
    }
    [membership] = memberships;
  }

  if (!membership) return null;

  const station = await loadActiveStation(membership);
  return station ? toContext(membership, station) : null;
};

const listActiveMemberships = async (userId) => {
  const memberships = await Membresia.find({ usuario: userId, estado: MEMBRESIA_ESTADOS.ACTIVE }).lean();
  const contexts = await Promise.all(memberships.map(async (membership) => {
    const station = await loadActiveStation(membership);
    return station ? toContext(membership, station) : null;
  }));
  return contexts.filter(Boolean);
};

module.exports = {
  STATION_HEADER,
  resolveMembership,
  listActiveMemberships
};
