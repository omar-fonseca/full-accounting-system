const usuarioService = require('../services/usuarioService');
const { sendSuccess } = require('../utils/response');

const actorFrom = (req) => ({
  userId: req.user._id,
  stationId: req.stationId,
  organizationId: req.organizationId,
  role: req.role
});

exports.crearUsuario = async (req, res, next) => {
  try {
    const user = await usuarioService.createMember(actorFrom(req), req.body);
    return sendSuccess(res, 201, 'Usuario agregado a la estación', { user });
  } catch (error) {
    next(error);
  }
};

exports.obtenerUsuario = async (req, res, next) => {
  try {
    const user = await usuarioService.getMember(actorFrom(req), req.params.id);
    return sendSuccess(res, 200, 'Usuario cargado correctamente', { user });
  } catch (error) {
    next(error);
  }
};

exports.actualizarUsuario = async (req, res, next) => {
  try {
    const user = await usuarioService.updateMember(actorFrom(req), req.params.id, req.body);
    return sendSuccess(res, 200, 'Usuario actualizado exitosamente', { user });
  } catch (error) {
    next(error);
  }
};

exports.eliminarUsuario = async (req, res, next) => {
  try {
    await usuarioService.revokeMember(actorFrom(req), req.params.id);
    return sendSuccess(res, 200, 'Acceso del usuario a la estación revocado');
  } catch (error) {
    next(error);
  }
};
