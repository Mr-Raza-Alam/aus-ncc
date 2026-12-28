const mongoose = require('mongoose');

/**
 * Cached MongoDB connection for serverless environments.
 * Reuses the same connection promise across warm invocations so we
 * don't open a new socket on every request.
 */
let cached = global.__mongooseConnection;

if (!cached) {
  cached = global.__mongooseConnection = { conn: null, promise: null };
}

async function connectDB() {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }

    cached.promise = mongoose
      .connect(uri, {
        dbName: 'aus-ncc',
        bufferCommands: false,
        family: 4, // Force IPv4 to prevent DNS resolution stalls
        serverSelectionTimeoutMS: 10000,
      })
      .then((m) => {
        console.log('MongoDB connected successfully');
        return m.connection;
      })
      .catch((err) => {
        cached.promise = null;
        cached.conn = null;
        throw err;
      });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (err) {
    cached.promise = null;
    cached.conn = null;
    throw err;
  }
}

module.exports = { connectDB };
