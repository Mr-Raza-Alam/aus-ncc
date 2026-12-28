const mongoose = require('mongoose');

const attendanceSettingsSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      unique: true,
      required: true,
      enum: ['3AB', '62AB'],
    },
    minAttendancePercent: {
      type: Number,
      default: 75,
      min: 1,
      max: 100,
    },
    geofenceRadiusMeters: {
      type: Number,
      default: 100,
      min: 10,
    },
    defaultVenueName: {
      type: String,
      trim: true,
      default: 'Assam University Parade Ground',
    },
    defaultVenueLat: {
      type: Number,
      default: 24.6865,
    },
    defaultVenueLng: {
      type: Number,
      default: 92.7483,
    },
    attendanceWindowMinutes: {
      type: Number,
      default: 30,
      min: 5,
    },
    classDays: {
      type: [String],
      default: ['Wednesday', 'Saturday'],
    },
    nerPortalUrl: {
      type: String,
      default: 'https://nerdashboard.com/',
    },
    lastPromotionAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AttendanceSettings', attendanceSettingsSchema);
