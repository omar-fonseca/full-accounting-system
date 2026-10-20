/**
 * Crea (o reutiliza) una organización, una estación y su PROPIETARIO.
 * Es idempotente: puede ejecutarse varias veces sin duplicar datos.
 *
 * Uso:
 *   BOOTSTRAP_OWNER_PASSWORD=... node scripts/bootstrap-tenant.js \
 *     --org "Mi Organización" --station "Estación Centro" \
 *     --owner-email dueno@correo.com --owner-name "Nombre Dueño" [--migrate-legacy-roles]
 *
 * La contraseña se lee de la variable de entorno para no dejarla en el historial de la terminal.
 * --migrate-legacy-roles crea membresías en esta estación para los usuarios que todavía
 * tienen el rol global heredado (ADMIN, PROPIETARIO, OPERARIO, CONTADOR).
 */

const loadEnv = require('../config/env');
loadEnv();

const { connectDB, disconnectDB } = require('../config/database');
const { Organizacion } = require('../src/models/organizacion');
const { Estacion } = require('../src/models/estacion');
const { Membresia, MEMBRESIA_ESTADOS } = require('../src/models/membresia');
const { Usuario, ESTADOS } = require('../src/models/usuario');
const { ROLES, ROLE_LIST } = require('../src/models/roles');

const parseArgs = (argv) => {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    if (next === undefined || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
};

const ensureMembership = async (userId, station, rol) => {
  const existing = await Membresia.findOne({ usuario: userId, estacion: station._id });
  if (existing) return { membership: existing, created: false };
  const membership = await Membresia.create({
    usuario: userId,
    estacion: station._id,
    organizacion: station.organizacion,
    rol,
    estado: MEMBRESIA_ESTADOS.ACTIVE
  });
  return { membership, created: true };
};

const run = async () => {
  const args = parseArgs(process.argv.slice(2));
  const orgName = args.org;
  const stationName = args.station;
  const ownerEmail = typeof args['owner-email'] === 'string' ? args['owner-email'].toLowerCase().trim() : null;
  const ownerName = args['owner-name'];
  const ownerPassword = process.env.BOOTSTRAP_OWNER_PASSWORD;

  if (!orgName || !stationName || !ownerEmail) {
    throw new Error('Faltan argumentos: --org, --station y --owner-email son obligatorios');
  }

  await connectDB();

  const organization = await Organizacion.findOneAndUpdate(
    { nombre: orgName },
    { $setOnInsert: { nombre: orgName } },
    { upsert: true, new: true }
  );

  const station = await Estacion.findOneAndUpdate(
    { organizacion: organization._id, nombre: stationName },
    { $setOnInsert: { organizacion: organization._id, nombre: stationName } },
    { upsert: true, new: true }
  );

  let owner = await Usuario.findOne({ email: ownerEmail });
  if (!owner) {
    if (!ownerName || !ownerPassword || ownerPassword.length < 8) {
      throw new Error('Para crear el propietario se requieren --owner-name y BOOTSTRAP_OWNER_PASSWORD (mínimo 8 caracteres)');
    }
    owner = await Usuario.create({ nombre: ownerName, email: ownerEmail, password: ownerPassword, estado: ESTADOS.ACTIVE });
    console.log(`Propietario creado: ${ownerEmail}`);
  }

  const ownerResult = await ensureMembership(owner._id, station, ROLES.PROPIETARIO);
  console.log(`Membresía PROPIETARIO ${ownerResult.created ? 'creada' : 'ya existía'} para ${ownerEmail}`);

  if (args['migrate-legacy-roles']) {
    const legacyUsers = await Usuario.collection
      .find({ role: { $in: ROLE_LIST } }, { projection: { _id: 1, email: 1, role: 1 } })
      .toArray();

    let created = 0;
    for (const legacyUser of legacyUsers) {
      const result = await ensureMembership(legacyUser._id, station, legacyUser.role);
      if (result.created) created += 1;
    }
    console.log(`Migración de roles heredados: ${created} membresías creadas de ${legacyUsers.length} usuarios con rol.`);
  }

  console.log(`Organización: ${organization._id}`);
  console.log(`Estación:     ${station._id}`);
};

run()
  .then(async () => {
    await disconnectDB();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('Bootstrap fallido:', error.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
