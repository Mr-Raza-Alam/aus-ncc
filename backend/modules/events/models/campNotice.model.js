const mongoose = require('mongoose');

const CAMP_TYPES = [
  'ANNUAL_TRAINING',     // ATC, CATC, Pre-RDC, Pre-TSC, IGC
  'CENTRALLY_ORGANISED', // TSC, ALC, RDC, BLC, EBSB/NIC, VSC, NSC, IDC
  'ATTACHMENT',          // Army Attachment, IMA, OTA, MH, AFMC
  'ADVENTURE',           // Trekking, Paragliding, Para Basic, Mountaineering, Sailing
  'INTERNATIONAL',       // YEP
  'SOCIAL_SERVICE',      // University Convocation, Swachh Bharat, Blood Donation, Independence Day, Republic Day
];

const applicantSchema = new mongoose.Schema({
  cadetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cadet', required: true },
  regimentalNo: { type: String, required: true },
  name: { type: String, required: true },
  rank: { type: String, default: 'Cadet' },
  wing: { type: String, enum: ['SD', 'SW'], default: 'SD' },
  department: { type: String, default: '' },
  year: { type: mongoose.Schema.Types.Mixed, default: 2 },
  status: {
    type: String,
    enum: ['applied', 'nominated', 'standby', 'rejected', 'attended', 'absent'],
    default: 'applied',
  },
  appliedAt: { type: Date, default: Date.now },
  isCampFormSubmitted: { type: Boolean, default: false },
  specialSkills: { type: String, default: '' }, // e.g. "Firing (.22 Marksman), Solo Singer, Guard of Honour"
  attendancePercent: { type: Number, default: 0 },
  hasAttendedPastCamp: { type: Boolean, default: false },
  feedback: {
    attended: { type: Boolean, default: false },
    experience: { type: String, default: '' }, // Cadet camp experience reflection
    roleOrDuty: { type: String, default: '' }, // e.g. "Camp Senior", "Mess In-charge", "Guard Commander"
    achievements: { type: String, default: '' }, // e.g. "Best Firer Gold Medal, Cultural 1st Prize"
    certificateNo: { type: String, default: '' },
    submittedAt: { type: Date },
    verifiedByAdmin: { type: Boolean, default: false },
  },
});

const campNoticeSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      required: true,
      enum: ['3AB', '62AB'],
      index: true,
    },
    title: { type: String, required: true, trim: true },
    campType: {
      type: String,
      required: true,
      enum: CAMP_TYPES,
      default: 'ANNUAL_TRAINING',
    },
    location: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    durationDays: { type: Number, default: 10 },
    vacancies: {
      sd: { type: Number, default: 0 },
      sw: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    eligibleYears: {
      type: [String],
      default: ['2nd Year', '3rd Year'], // Default 2nd year onwards
    },
    eligibleCert: {
      type: String,
      enum: ['all', 'B', 'C'],
      default: 'all',
    },
    applicationDeadline: { type: Date, default: null },
    votingOpen: { type: Boolean, default: false },
    votingDeadline: { type: Date, default: null },
    circularDocUrl: { type: String, default: '' },
    instructions: { type: String, default: '' },
    status: {
      type: String,
      enum: ['draft', 'published', 'selection_closed', 'in_progress', 'completed', 'cancelled'],
      default: 'published',
      index: true,
    },
    applicants: [applicantSchema],
    emailMilestones: {
      first: { type: Boolean, default: false },
      half: { type: Boolean, default: false },
      complete: { type: Boolean, default: false },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    collection: 'camp_notices',
  }
);

campNoticeSchema.index({ unit: 1, status: 1 });
campNoticeSchema.index({ unit: 1, startDate: -1 });

module.exports = mongoose.model('CampNotice', campNoticeSchema);

