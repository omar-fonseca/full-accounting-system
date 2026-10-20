/**
 * Configuración de JWT
 * Maneja la generación y verificación de tokens de acceso y refresh
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
const JWT_ALGORITHM = 'HS256';
const MIN_PRODUCTION_SECRET_LENGTH = 32;

const TOKEN_TYPES = Object.freeze({
  ACCESS: 'access',
  REFRESH: 'refresh'
});

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET no está definido en las variables de entorno');
}

if (process.env.NODE_ENV === 'production' && JWT_SECRET.length < MIN_PRODUCTION_SECRET_LENGTH) {
  throw new Error(`JWT_SECRET debe tener al menos ${MIN_PRODUCTION_SECRET_LENGTH} caracteres en producción`);
}

/**
 * El token solo identifica al usuario. El rol y la estación se resuelven en cada
 * petición contra la Membresía activa, para que una revocación tenga efecto inmediato.
 */
const sign = (userId, type, expiresIn) => jwt.sign(
  { userId: String(userId), type },
  JWT_SECRET,
  { expiresIn, algorithm: JWT_ALGORITHM }
);

const verifyTyped = (token, expectedType) => {
  const payload = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
  if (payload.type !== expectedType) {
    throw new jwt.JsonWebTokenError('Tipo de token inválido');
  }
  return payload;
};

const generateAccessToken = (userId) => sign(userId, TOKEN_TYPES.ACCESS, JWT_EXPIRES_IN);
const generateRefreshToken = (userId) => sign(userId, TOKEN_TYPES.REFRESH, JWT_REFRESH_EXPIRES_IN);
const verifyAccessToken = (token) => verifyTyped(token, TOKEN_TYPES.ACCESS);
const verifyRefreshToken = (token) => verifyTyped(token, TOKEN_TYPES.REFRESH);

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  TOKEN_TYPES,
  JWT_EXPIRES_IN,
  JWT_REFRESH_EXPIRES_IN
};
