const mongoose = require('mongoose');
const { assertTenantFilter } = require('../src/models/plugins/tenantScope');
const { Venta } = require('../src/models/venta');

const STATION_ID = '64b000000000000000000001';

describe('tenantScope — filtro de estación obligatorio', () => {
  it.each([
    ['ObjectId en texto', { estacion: STATION_ID }],
    ['instancia de ObjectId', { estacion: new mongoose.Types.ObjectId(STATION_ID) }]
  ])('acepta %s', (_name, filter) => {
    expect(() => assertTenantFilter(filter, 'estacion', 'Venta')).not.toThrow();
  });

  it.each([
    ['filtro vacío', {}],
    ['sin filtro', undefined],
    ['$ne', { estacion: { $ne: STATION_ID } }],
    ['$exists', { estacion: { $exists: true } }],
    ['$in', { estacion: { $in: [STATION_ID] } }],
    ['valor no ObjectId', { estacion: 'todas' }]
  ])('rechaza %s', (_name, filter) => {
    expect(() => assertTenantFilter(filter, 'estacion', 'Venta')).toThrow('sin filtro de tenant');
  });

  it.each([
    ['find', () => Venta.find({})],
    ['findOne por id', () => Venta.findOne({ _id: '64d000000000000000000001' })],
    ['findById', () => Venta.findById('64d000000000000000000001')],
    ['countDocuments', () => Venta.countDocuments({})],
    ['updateMany', () => Venta.updateMany({}, { $set: { status: 'CANCELLED' } })],
    ['deleteMany', () => Venta.deleteMany({ status: 'COMPLETED' })]
  ])('el modelo Venta bloquea %s sin estación antes de consultar la base', async (_name, buildQuery) => {
    await expect(buildQuery().exec()).rejects.toThrow('sin filtro de tenant');
  });

  it('el modelo Venta bloquea agregaciones que no empiezan filtrando por estación', async () => {
    await expect(Venta.aggregate([{ $group: { _id: null, total: { $sum: '$total' } } }]).exec()).rejects.toThrow('sin filtro de tenant');
  });
});
