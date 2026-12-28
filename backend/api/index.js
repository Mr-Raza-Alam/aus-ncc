const app = require('../app');
const { connectDB } = require('../shared/db');

module.exports = async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const isHealthCheck = urlPath === '/' || urlPath === '/api/health' || urlPath === '/favicon.ico';

  try {
    await connectDB();
  } catch (err) {
    console.error('[VERCEL_DB_ERROR]', err?.message || err);
    if (isHealthCheck) {
      return res.status(200).json({
        success: false,
        message: 'AUS-NCC API reached, but MongoDB connection failed.',
        error: err?.message || 'Database connection error',
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Database connection failed.',
      error: err?.message || 'Unable to connect to MongoDB',
    });
  }

  return app(req, res);
};
