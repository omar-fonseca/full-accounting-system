function createUserRepository(Usuario) {
  const emailQuery = (email) => ({ email: { $regex: '^' + email.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&') + '$', $options: 'i' } });
  return {
    async credentials(email) {
      // Compatibilidad con mayúsculas legacy; rechazar identidades ambiguas.
      const matches = await Usuario.find(emailQuery(email)).select('+contraseña +tokenVersion').limit(2);
      return matches.length === 1 ? matches[0] : null;
    },
    emailExists: (email) => Usuario.exists(emailQuery(email)),
    findIdentity: (id) => Usuario.findById(id).select('+tokenVersion'),
    findScoped: (id, station) => Usuario.findOne({ _id: id, station_id: station, active: true }),
    findScopedCredentials: (id, station) => Usuario.findOne({ _id: id, station_id: station, active: true }).select('+contraseña +tokenVersion'),
    create: (data) => Usuario.create(data),
    save: (user) => user.save(),
    revoke: (id, station) => Usuario.updateOne({ _id: id, station_id: station }, { $inc: { tokenVersion: 1, __v: 1 } }),
    deactivateCollaborator: (id, station, role) => Usuario.findOneAndUpdate(
      { _id: id, station_id: station, role, active: true },
      { $set: { active: false }, $inc: { tokenVersion: 1, __v: 1 } }, { new: true }),
  };
}
module.exports = { createUserRepository };
