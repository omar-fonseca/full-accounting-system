const bcrypt = require('bcrypt');
const { ROLES, hasIdentity } = require('../constants/roles');
const { userDto } = require('../dto/userDto');
const { HttpError } = require('../utils/http');
const unauthorized = () => new HttpError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña inválidos.');
const missing = () => new HttpError(404, 'USER_NOT_FOUND', 'Usuario no encontrado.');
function createIdentityService(repository, tokens, config, dummyHash) {
  return {
    async login(input) {
      const user = await repository.credentials(input.email);
      const matches = await bcrypt.compare(input.contraseña, user?.contraseña || dummyHash);
      if (!matches || !hasIdentity(user)) throw unauthorized();
      return { token: tokens.sign(user), expiresIn: config.tokenSeconds, user: userDto(user) };
    },
    async register(actor, input) {
      if (actor.role !== ROLES.ADMIN) throw new HttpError(403, 'FORBIDDEN', 'Acceso denegado.');
      if (await repository.emailExists(input.email)) throw new HttpError(409, 'EMAIL_CONFLICT', 'El correo ya está registrado.');
      const user = await repository.create({
        ...input, contraseña: await bcrypt.hash(input.contraseña, 12),
        station_id: actor.station_id, active: true, tokenVersion: 0,
      });
      return userDto(user);
    },
    async getUser(actor, id) {
      if (actor.role !== ROLES.ADMIN && actor.id !== id) throw missing();
      const user = await repository.findScoped(id, actor.station_id);
      if (!user) throw missing();
      return userDto(user);
    },
    async updateUser(actor, id, input) {
      if (actor.role !== ROLES.ADMIN) throw new HttpError(403, 'FORBIDDEN', 'Acceso denegado.');
      const user = await repository.findScopedCredentials(id, actor.station_id);
      if (!user) throw missing();
      if (user.role === ROLES.ADMIN && actor.id !== id) throw new HttpError(403, 'FORBIDDEN', 'No puedes modificar otro administrador.');
      const sensitive = input.email !== undefined || input.contraseña !== undefined;
      if (actor.id === id && sensitive && (!input.contraseñaActual || !await bcrypt.compare(input.contraseñaActual, user.contraseña))) {
        throw new HttpError(403, 'PASSWORD_REQUIRED', 'Confirma tu contraseña actual.');
      }
      if (input.email !== undefined && input.email !== user.email && await repository.emailExists(input.email)) {
        throw new HttpError(409, 'EMAIL_CONFLICT', 'El correo ya está registrado.');
      }
      if (input.nombre !== undefined) user.nombre = input.nombre;
      if (input.email !== undefined) user.email = input.email;
      if (input.contraseña !== undefined) user.contraseña = await bcrypt.hash(input.contraseña, 12);
      if (sensitive) user.tokenVersion += 1;
      await repository.save(user);
      return userDto(user);
    },
    async deleteUser(actor, id) {
      if (actor.role !== ROLES.ADMIN) throw new HttpError(403, 'FORBIDDEN', 'Acceso denegado.');
      if (id === actor.id) throw new HttpError(403, 'FORBIDDEN', 'No puedes desactivar tu propia cuenta.');
      const user = await repository.findScoped(id, actor.station_id);
      if (!user) throw missing();
      if (user.role !== ROLES.COLLABORATOR) throw new HttpError(403, 'FORBIDDEN', 'La baja de administradores requiere gestión operativa.');
      if (!await repository.deactivateCollaborator(id, actor.station_id, ROLES.COLLABORATOR)) throw missing();
    },
    logout: (actor) => repository.revoke(actor.id, actor.station_id),
  };
}
module.exports = { createIdentityService };
