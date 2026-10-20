class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
function errorHandler(error, _req, res, _next) {
  if (res.headersSent) return _next(error);
  if (error.code === 11000) return res.status(409).json({ code: 'EMAIL_CONFLICT', message: 'El correo ya está registrado.' });
  if (error.name === 'VersionError') return res.status(409).json({ code: 'CONFLICT', message: 'Los datos cambiaron. Vuelve a consultar.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ code: 'BODY_LIMIT', message: 'Solicitud demasiado grande.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ code: 'INVALID_JSON', message: 'JSON inválido.' });
  if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ code: 'INVALID_INPUT', message: 'Datos inválidos.' });
  const status = error instanceof HttpError ? error.status : 500;
  if (status >= 500) console.error(JSON.stringify({ event: 'request_failed', type: error.name }));
  return res.status(status).json({
    code: error instanceof HttpError ? error.code : 'INTERNAL_ERROR',
    message: error instanceof HttpError ? error.message : 'Error interno del servidor.' });
}
module.exports = { HttpError, asyncHandler, errorHandler };
