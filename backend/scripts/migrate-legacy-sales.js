/**
 * Migra ventas creadas antes del modelo multi-tenant:
 *  - asigna estación y organización,
 *  - convierte importes en pesos con decimales a centavos enteros,
 *  - completa taxRateBps/taxTotal por ítem (los impuestos heredados eran globales a la venta).
 *
 * Por defecto solo informa (dry-run). Con --apply copia antes las ventas afectadas
 * a una colección de respaldo y después las actualiza. Es idempotente: solo toca
 * ventas sin campo "estacion".
 *
 * Uso:
 *   node scripts/migrate-legacy-sales.js --station <estacionId> [--employee <usuarioId>] [--apply]
 */

const loadEnv = require('../config/env');
loadEnv();

const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('../config/database');
const { Estacion } = require('../src/models/estacion');
const { isValidQuantity, lineTotal } = require('../src/utils/money');

const LEGACY_FILTER = { estacion: { $exists: false } };

const toCents = (pesos) => Math.round((Number(pesos) || 0) * 100);

const parseArgs = (argv) => ({
  station: argv[argv.indexOf('--station') + 1],
  employee: argv.includes('--employee') ? argv[argv.indexOf('--employee') + 1] : null,
  apply: argv.includes('--apply')
});

/**
 * Los impuestos heredados se asignan completos al primer ítem para que la suma por ítem
 * coincida con el total de impuestos de la venta; la tasa queda en 0 porque no se conoce.
 */
const convertSale = (sale, station, fallbackEmployee) => {
  const items = (sale.items || []).map((item, index) => {
    const unitPrice = toCents(item.unitPrice);
    const total = isValidQuantity(item.quantity) ? lineTotal(item.quantity, unitPrice) : toCents(item.total);
    return { ...item, unitPrice, total, taxRateBps: 0, taxTotal: index === 0 ? toCents(sale.taxes) : 0 };
  });
  const subtotal = items.reduce((acc, item) => acc + item.total, 0);
  const taxes = toCents(sale.taxes);

  return {
    estacion: station._id,
    organizacion: station.organizacion,
    currency: 'COP',
    employee: sale.employee || fallbackEmployee,
    items,
    subtotal,
    taxes,
    total: subtotal + taxes
  };
};

const run = async () => {
  const { station: stationId, employee, apply } = parseArgs(process.argv.slice(2));
  if (!mongoose.isValidObjectId(stationId)) throw new Error('--station debe ser un ObjectId válido');
  if (employee && !mongoose.isValidObjectId(employee)) throw new Error('--employee debe ser un ObjectId válido');

  await connectDB();

  const station = await Estacion.findById(stationId).lean();
  if (!station) throw new Error(`No existe la estación ${stationId}`);

  const collection = mongoose.connection.collection('ventas');
  const legacySales = await collection.find(LEGACY_FILTER).toArray();
  console.log(`Ventas heredadas encontradas: ${legacySales.length}`);

  const fallbackEmployee = employee ? new mongoose.Types.ObjectId(employee) : null;
  const withoutEmployee = legacySales.filter((sale) => !sale.employee).length;
  if (withoutEmployee > 0 && !fallbackEmployee) {
    throw new Error(`${withoutEmployee} ventas no tienen empleado; indica --employee <usuarioId> para asignarlas`);
  }

  const conversions = legacySales.map((sale) => ({ _id: sale._id, update: convertSale(sale, station, fallbackEmployee) }));
  const mismatched = legacySales.filter((sale, index) => toCents(sale.total) !== conversions[index].update.total);
  if (mismatched.length > 0) {
    console.warn(`Atención: ${mismatched.length} ventas tenían un total distinto de la suma de sus ítems; se usa la suma recalculada.`);
  }

  if (!apply) {
    console.log('Dry-run: no se modificó nada. Ejecuta con --apply para migrar.');
    return;
  }
  if (legacySales.length === 0) return;

  const backupName = `ventas_backup_${Date.now()}`;
  await mongoose.connection.collection(backupName).insertMany(legacySales);
  console.log(`Respaldo creado en la colección ${backupName}`);

  const result = await collection.bulkWrite(conversions.map(({ _id, update }) => ({
    updateOne: { filter: { _id, ...LEGACY_FILTER }, update: { $set: update } }
  })));
  console.log(`Ventas migradas: ${result.modifiedCount}`);
};

run()
  .then(async () => {
    await disconnectDB();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('Migración fallida:', error.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
