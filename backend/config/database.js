const mongoose = require('mongoose');

const SERVER_SELECTION_TIMEOUT_MS = 10000;

/**
 * Conecta a MongoDB. Lanza un error si falta la URI o si la conexión falla,
 * para que el arranque del servidor pueda abortar antes de aceptar tráfico.
 */
const connectDB = async (uri = process.env.MONGODB_URI) => {
  if (!uri) {
    throw new Error('MONGODB_URI no está definida en las variables de entorno');
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS });
  console.log('Conexión a MongoDB establecida.');
  return mongoose.connection;
};

const disconnectDB = async () => {
  await mongoose.disconnect();
};

module.exports = connectDB;
module.exports.connectDB = connectDB;
module.exports.disconnectDB = disconnectDB;
