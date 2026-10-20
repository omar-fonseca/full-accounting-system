/**
 * Roles del sistema. El rol de un usuario depende de la estación:
 * se asigna en su Membresía, no en el documento de Usuario.
 */
const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  PROPIETARIO: 'PROPIETARIO',
  OPERARIO: 'OPERARIO',
  CONTADOR: 'CONTADOR'
});

const ROLE_LIST = Object.freeze(Object.values(ROLES));

/**
 * Roles que cada rol puede asignar, modificar o revocar dentro de su estación.
 */
const MANAGEABLE_ROLES = Object.freeze({
  [ROLES.PROPIETARIO]: ROLE_LIST,
  [ROLES.ADMIN]: [ROLES.ADMIN, ROLES.OPERARIO, ROLES.CONTADOR],
  [ROLES.OPERARIO]: [],
  [ROLES.CONTADOR]: []
});

const canManageRole = (actorRole, targetRole) => (MANAGEABLE_ROLES[actorRole] || []).includes(targetRole);

module.exports = {
  ROLES,
  ROLE_LIST,
  canManageRole
};
