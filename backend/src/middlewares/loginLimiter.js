const { createHash } = require('node:crypto');
const { HttpError, asyncHandler } = require('../utils/http');
function createLoginLimiter(collection, now = Date.now) {
  const windowMs = 15 * 60 * 1000;
  async function hit(key, limit, time) {
    const bucket = Math.floor(time / windowMs);
    const id = createHash('sha256').update(`${key}:${bucket}`).digest('hex');
    const filter = { _id: id };
    const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } };
    let record;
    try { record = await collection.findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after', includeResultMetadata: false }); }
    catch (error) {
      if (error.code !== 11000) throw error;
      record = await collection.findOneAndUpdate(filter, { $inc: { count: 1 } }, { returnDocument: 'after', includeResultMetadata: false });
    }
    return record && record.count <= limit;
  }
  return asyncHandler(async (req, res, next) => {
    const time = now();
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : '';
    let allowed;
    try {
      const ipAllowed = await hit(`ip:${req.ip}`, 30, time);
      allowed = ipAllowed && await hit(`pair:${req.ip}:${email}`, 10, time);
    } catch { throw new HttpError(503, 'AUTH_UNAVAILABLE', 'Autenticación temporalmente no disponible.'); }
    if (!allowed) {
      res.set('Retry-After', String(Math.ceil((windowMs - time % windowMs) / 1000)));
      throw new HttpError(429, 'RATE_LIMITED', 'Demasiados intentos. Inténtalo más tarde.');
    }
    next();
  });
}
module.exports = { createLoginLimiter };
