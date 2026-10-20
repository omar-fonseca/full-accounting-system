const { ROLES } = require('../constants/roles');
function requireRole(roles) {
  if (!Array.isArray(roles) || !roles.length || roles.some((role) => !Object.values(ROLES).includes(role))) throw new Error('Lista de roles inválida.');
  const allowed = new Set(roles);
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Inicia sesión.' });
    if (!allowed.has(req.user.role)) return res.status(403).json({ code: 'FORBIDDEN', message: 'Acceso denegado.' });
    next();
  };
}
module.exports = { requireRole };
