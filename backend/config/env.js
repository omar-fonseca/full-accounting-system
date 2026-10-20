function loadConfig(env = process.env) {
  const required = (key) => {
    const value = env[key]?.trim();
    if (!value) throw new Error(`Configuración requerida: ${key}`);
    return value;
  };
  const secret = required('JWT_SECRET');
  if (Buffer.byteLength(secret) < 32 || /process\.env|replace_with|change.me/i.test(secret)) throw new Error('JWT_SECRET debe ser aleatorio, privado y tener al menos 32 bytes.');
  const mongoUri = required('MONGODB_URI');
  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) throw new Error('MONGODB_URI inválida.');
  const origin = required('FRONTEND_URL');
  const url = new URL(origin);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) throw new Error('FRONTEND_URL debe ser un origen HTTP(S) sin ruta.');
  const production = env.NODE_ENV === 'production';
  if (production && url.protocol !== 'https:') throw new Error('Producción requiere FRONTEND_URL HTTPS.');
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT inválido.');
  const trustProxy = env.TRUST_PROXY?.trim();
  if (trustProxy && !['loopback', 'linklocal', 'uniquelocal'].includes(trustProxy) &&
      !/^[\da-fA-F.:/]+(?:\s*,\s*[\da-fA-F.:/]+)*$/.test(trustProxy)) throw new Error('TRUST_PROXY debe identificar IPs/CIDRs de proxies confiables.');
  return Object.freeze({ port, mongoUri, origin, production, secret,
    issuer: 'accounting-sc', audience: 'accounting-sc-web', tokenSeconds: 900,
    trustProxy: trustProxy ? trustProxy.split(',').map((item) => item.trim()) : false });
}
module.exports = { loadConfig };
