const { hasIdentity } = require('../constants/roles');
const { userDto } = require('../dto/userDto');
const { HttpError, asyncHandler } = require('../utils/http');
function createRequireAuth(tokens, repository) {
  return asyncHandler(async function requireAuth(req, _res, next) {
    const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.get('Authorization') || '');
    if (!match || match[1].length > 4096) throw new HttpError(401, 'UNAUTHORIZED', 'Inicia sesión.');
    let claims;
    try { claims = tokens.verify(match[1]); }
    catch { throw new HttpError(401, 'UNAUTHORIZED', 'Sesión inválida o expirada.'); }
    const user = await repository.findIdentity(claims.sub);
    if (!hasIdentity(user) || user.tokenVersion !== claims.sv) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Sesión revocada o usuario no habilitado.');
    }
    req.user = Object.freeze(userDto(user));
    next();
  });
}
module.exports = { createRequireAuth };
