const { loginInput, registrationInput } = require('../validations/identity');
function createAuthController(service) {
  return {
    async iniciarSesion(req, res) {
      res.json({ message: 'Inicio de sesión exitoso.', ...await service.login(loginInput(req.body)) });
    },
    async registrarUsuario(req, res) {
      const user = await service.register(req.user, registrationInput(req.body));
      res.status(201).json({ message: 'Usuario registrado exitosamente.', user });
    },
    me(req, res) { res.json({ user: req.user }); },
    async logout(req, res) { await service.logout(req.user); res.sendStatus(204); },
  };
}
module.exports = { createAuthController };
