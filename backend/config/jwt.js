const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
function createTokenService(config) {
  return {
    sign(user) {
      return jwt.sign({ sv: user.tokenVersion }, config.secret, {
        algorithm: 'HS256', subject: String(user._id), jwtid: randomUUID(),
        issuer: config.issuer, audience: config.audience, expiresIn: config.tokenSeconds });
    },
    verify(token) {
      const claims = jwt.verify(token, config.secret, {
        algorithms: ['HS256'], issuer: config.issuer, audience: config.audience, maxAge: config.tokenSeconds });
      if (typeof claims !== 'object' || !/^[a-f\d]{24}$/i.test(claims.sub) ||
          !Number.isSafeInteger(claims.sv) || claims.sv < 0 ||
          !Number.isInteger(claims.exp) || !Number.isInteger(claims.iat) || !claims.jti) throw new Error('Invalid token claims');
      return claims;
    },
  };
}
module.exports = { createTokenService };
