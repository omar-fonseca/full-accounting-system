const mongoose = require('mongoose');
async function connectDatabase(uri) {
  mongoose.set('bufferCommands', false);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false });
}
module.exports = { connectDatabase, disconnectDatabase: () => mongoose.disconnect() };
