export const ROLES = Object.freeze({ ADMIN: 'Administrador', COLLABORATOR: 'Colaborador' });
export function dashboardFor(role) {
  if (role === ROLES.ADMIN) return '/admin-dashboard';
  if (role === ROLES.COLLABORATOR) return '/collaborator-dashboard';
  return '/unauthorized';
}
