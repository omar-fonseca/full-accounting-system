const path = require('node:path');
const bcrypt = require('bcrypt');
const Usuario = require('../src/models/usuario');
const { loadConfig } = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const { registrationInput, userId } = require('../src/validations/identity');
const { ROLES, STATION_PATTERN } = require('../src/constants/roles');
const { createUserRepository } = require('../src/repositories/userRepository');

async function prepare() {
  // Solo inspección e índice aditivo; no normaliza ni elimina usuarios.
  const duplicate = await Usuario.collection.aggregate([
    { $match: { email: { $type: 'string' } } },
    { $group: { _id: { $toLower: { $trim: { input: '$email' } } }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } }, { $limit: 1 },
  ]).hasNext();
  if (duplicate) throw new Error('Existen correos ambiguos. Resolverlos antes de preparar IAM.');
  await Usuario.collection.createIndex({ email: 1 }, { unique: true });
  console.info('Índice de email preparado. No se modificaron cuentas.');
}
async function provision(mode, env = process.env) {
  if (mode === 'prepare') return prepare();
  if (!STATION_PATTERN.test(env.IAM_STATION_ID || '')) throw new Error('IAM_STATION_ID requerida e inválida si contiene espacios.');
  const repository = createUserRepository(Usuario);
  if (mode === 'bootstrap') {
    const input = registrationInput({
      nombre: env.IAM_ADMIN_NAME, email: env.IAM_ADMIN_EMAIL,
      contraseña: env.IAM_ADMIN_PASSWORD, role: ROLES.ADMIN,
    });
    if (await Usuario.exists({ station_id: env.IAM_STATION_ID, role: ROLES.ADMIN, active: true })) throw new Error('La estación ya tiene un administrador.');
    if (await repository.emailExists(input.email)) throw new Error('La cuenta existe. Para una cuenta legacy utiliza assign.');
    await Usuario.create({ ...input, contraseña: await bcrypt.hash(input.contraseña, 12),
      station_id: env.IAM_STATION_ID, active: true, tokenVersion: 0 });
    console.info('Administrador creado. Elimina las variables IAM_ADMIN_PASSWORD del entorno.');
    return;
  }
  if (mode === 'assign') {
    const id = userId(env.IAM_USER_ID);
    if (!Object.values(ROLES).includes(env.IAM_ROLE)) throw new Error('IAM_ROLE debe ser Administrador o Colaborador.');
    const user = await Usuario.collection.findOne({ _id: new (require('mongoose').Types.ObjectId)(id) });
    if (!user || user.role || user.station_id) throw new Error('Solo se asignan cuentas legacy sin rol ni estación.');
    const matches = await Usuario.collection.countDocuments({ email: user.email });
    if (matches !== 1) throw new Error('Identidad ambigua; resolver antes de asignar.');
    const result = await Usuario.collection.updateOne(
      { _id: user._id, role: { $exists: false }, station_id: { $exists: false } },
      { $set: { role: env.IAM_ROLE, station_id: env.IAM_STATION_ID, active: true, updatedAt: new Date() },
        $inc: { tokenVersion: 1, __v: 1 } });
    if (result.modifiedCount !== 1) throw new Error('La cuenta cambió. Revisar asignación.');
    console.info('Rol y estación asignados; contraseña conservada y sesiones revocadas.');
    return;
  }
  throw new Error('Comando esperado: prepare, bootstrap o assign.');
}
async function main() {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
  try {
    const config = loadConfig();
    await connectDatabase(config.mongoUri);
    await provision(process.argv[2]);
  } catch (error) {
    console.error(error.name === 'MongoServerError' || error.name.includes('Mongo') ?
      'Operación IAM fallida. Revisa conexión, índices y duplicados.' : error.message);
    process.exitCode = 1;
  } finally { await disconnectDatabase(); }
}
if (require.main === module) void main();
module.exports = { provision, prepare };
