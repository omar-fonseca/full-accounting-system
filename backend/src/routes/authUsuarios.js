const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const usuarioController = require("../controllers/usuarioController");
const { authenticate, authorize } = require("../middlewares/authMiddleware");
const { ROLES } = require("../models/roles");
const {
  validateLogin,
  validateUserId,
  validateCreateMember,
  validateUpdateMember,
  handleValidationErrors
} = require("../validators/authValidator");

const userManagers = [ROLES.ADMIN, ROLES.PROPIETARIO];

// Rutas de autenticación. No hay registro público: los usuarios se crean en POST /auth/usuarios.
router.post("/login", validateLogin, handleValidationErrors, authController.login);
router.post("/logout", authenticate, authController.logout);
router.post("/refresh", authController.refreshToken);
router.get("/me", authenticate, authController.getMe);

// Gestión de usuarios dentro de la estación indicada en X-Station-Id
router.post("/usuarios", authenticate, authorize(...userManagers), validateCreateMember, handleValidationErrors, usuarioController.crearUsuario);
router.get("/usuario/:id", authenticate, authorize(...userManagers), validateUserId, handleValidationErrors, usuarioController.obtenerUsuario);
router.put("/usuario/:id", authenticate, authorize(...userManagers), validateUpdateMember, handleValidationErrors, usuarioController.actualizarUsuario);
router.delete("/usuario/:id", authenticate, authorize(...userManagers), validateUserId, handleValidationErrors, usuarioController.eliminarUsuario);

module.exports = router;
