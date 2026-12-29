const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { connectDB } = require('./shared/db');

const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const attendanceRoutes = require('./modules/attendance/attendance.routes');
const selectionRoutes = require('./modules/selection/selection.routes');
const learningRoutes = require('./modules/learning/learning.routes');
const eventsRoutes = require('./modules/events/events.routes');
const vendorRoutes = require('./modules/users/vendor.routes');
const galleryRoutes = require('./modules/gallery/gallery.routes');

const app = express();

// Disable ETags & browser caching on dynamic API responses to prevent stale 304 reads
app.set('etag', false);

// Core middleware
const normalizeOrigin = (url) => String(url || '').trim().replace(/\/+$/, '');
const allowedOrigins = new Set(
  [
    'https://aus-ncc-ijqq.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : []),
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
);

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser clients (health checks, mobile apps, CLI) with no Origin header
      if (!origin || allowedOrigins.has(normalizeOrigin(origin))) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);
app.use(helmet());
// app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

// Silence favicon requests on API root
app.get('/favicon.ico', (_req, res) => res.status(204).end());

// Root endpoint for API server
app.get('/', (_req, res) => {
  res.json({
    success: true,
    name: 'AUS-NCC Portal API Server',
    status: 'online',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth',
      users: '/api/users',
    },
  });
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'AUS-NCC API is active',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/selection', selectionRoutes);
app.use('/api/learning', learningRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/vendor', vendorRoutes);
app.use('/api/gallery', galleryRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.' });
});

// Global error handler
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[ERROR] Unhandled error:', err);
  const status = err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
});

// Start server locally (not on Vercel)
const isVercel = process.env.VERCEL === '1' || process.env.VERCEL === 'true';
if (!isVercel) {
  const PORT = process.env.PORT || 5000;

  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('[ERROR] Failed to connect to MongoDB:', err.message);
      console.error('Please check your MONGODB_URI in backend/.env or start your MongoDB service.');
    });
}

module.exports = app;
