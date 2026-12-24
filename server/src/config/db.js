import mongoose from 'mongoose';

export async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  const host = mongoose.connection.host;
  const dbName = mongoose.connection.name;
  console.log(`MongoDB connected: ${host}/${dbName}`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
