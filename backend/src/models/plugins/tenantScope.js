const mongoose = require('mongoose');

const SCOPED_QUERY_OPERATIONS = [
  'find',
  'findOne',
  'countDocuments',
  'distinct',
  'findOneAndUpdate',
  'findOneAndDelete',
  'findOneAndReplace',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany'
];

const tenantError = (modelName, field) => new Error(
  `Consulta sobre ${modelName} sin filtro de tenant: "${field}" debe ser un ObjectId concreto`
);

/**
 * El filtro de tenant debe ser un identificador concreto. Operadores como
 * { $ne }, { $exists } o { $in } abrirían la consulta a otras estaciones.
 */
const assertTenantFilter = (filter, field, modelName) => {
  const value = filter ? filter[field] : undefined;
  if (!value || !mongoose.isValidObjectId(value)) {
    throw tenantError(modelName, field);
  }
};

/**
 * Defensa en profundidad para colecciones multi-tenant: toda consulta, actualización,
 * borrado o agregación debe filtrar por el campo de tenant. Un olvido en el código
 * falla en lugar de devolver datos de otra estación.
 * Solo scripts de mantenimiento pueden omitirlo con .setOptions({ skipTenantScope: true }).
 */
const tenantScope = (schema, { field }) => {
  schema.pre(SCOPED_QUERY_OPERATIONS, function enforceTenantFilter() {
    if (this.getOptions().skipTenantScope) return;
    assertTenantFilter(this.getFilter(), field, this.model.modelName);
  });

  schema.pre('aggregate', function enforceTenantMatch() {
    if (this.options && this.options.skipTenantScope) return;
    const [firstStage] = this.pipeline();
    assertTenantFilter(firstStage && firstStage.$match, field, this._model.modelName);
  });
};

module.exports = {
  tenantScope,
  assertTenantFilter
};
