const express = require('express');
const { ROLES } = require('../constants/roles');
const { requireRole } = require('../middlewares/requireRole');
const { asyncHandler } = require('../utils/http');
const { createAuthController } = require('../controllers/authController');
const { createUsuarioController } = require('../controllers/usuarioController');
function createAuthRoutes({ service, requireAuth, loginLimiter }) {
  const router = express.Router();
  const auth = createAuthController(service);
  const users = createUsuarioController(service);
  router.post('/login', loginLimiter, asyncHandler(auth.iniciarSesion));
  router.use(requireAuth);
  router.get('/me', auth.me);
  router.post('/logout', asyncHandler(auth.logout));
  router.post('/register', requireRole([ROLES.ADMIN]), asyncHandler(auth.registrarUsuario));
  router.get('/usuario/:id', asyncHandler(users.obtenerUsuario));
  router.put('/usuario/:id', requireRole([ROLES.ADMIN]), asyncHandler(users.actualizarUsuario));
  router.delete('/usuario/:id', requireRole([ROLES.ADMIN]), asyncHandler(users.eliminarUsuario));
  return router;
}
module.exports = { createAuthRoutes };
