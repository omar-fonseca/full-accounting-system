const { userId, updateInput } = require('../validations/identity');
function createUsuarioController(service) {
  return {
    async obtenerUsuario(req, res) { res.json(await service.getUser(req.user, userId(req.params.id))); },
    async actualizarUsuario(req, res) {
      const user = await service.updateUser(req.user, userId(req.params.id), updateInput(req.body));
      res.json({ message: 'Usuario actualizado exitosamente.', user });
    },
    async eliminarUsuario(req, res) {
      await service.deleteUser(req.user, userId(req.params.id));
      res.json({ message: 'Usuario desactivado exitosamente.' });
    },
  };
}
module.exports = { createUsuarioController };
