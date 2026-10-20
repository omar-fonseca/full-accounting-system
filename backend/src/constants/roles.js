const ROLES = Object.freeze({ ADMIN: 'Administrador', COLLABORATOR: 'Colaborador' });
const STATION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
function hasIdentity(user) {
  return Boolean(user && user.active === true && Object.values(ROLES).includes(user.role) &&
    typeof user.station_id === 'string' && STATION_PATTERN.test(user.station_id));
}
module.exports = { ROLES, STATION_PATTERN, hasIdentity };
