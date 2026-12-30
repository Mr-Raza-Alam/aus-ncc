const mongoose = require('mongoose');

const volunteerSchema = new mongoose.Schema(
  {
    cadetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cadet',
      required: true,
    },
    regimentalNo: { type: String, required: true },
    name: { type: String, required: true },
    rank: { type: String, default: 'Cadet' },
    year: { type: mongoose.Schema.Types.Mixed, default: 1 },
    wing: { type: String, enum: ['SD', 'SW'], default: 'SD' },
    unit: { type: String, enum: ['3AB', '62AB'], default: '3AB' },
    phone: { type: String, default: '' },
    rolePreference: { type: String, default: 'General Volunteer' },
    assignedRole: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'rejected', 'applied', 'nominated', 'standby', 'attended', 'absent'],
      default: 'pending',
    },
    rollCall: {
      type: String,
      enum: ['none', 'present', 'absent'],
      default: 'none',
    },
    attendancePercent: { type: Number, default: 0 },
    appliedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const eventNoticeSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      required: true,
      enum: ['3AB', '62AB'],
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    eventType: {
      type: String,
      enum: ['CEREMONIAL', 'PROTOCOL', 'SSCD', 'TRAINING_SPORTS', 'CAMP_PREP'],
      default: 'CEREMONIAL',
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
    },
    reportingTime: {
      type: String,
      default: '',
    },
    reportingTimeNotified: {
      type: Boolean,
      default: false,
    },
    venue: {
      type: String,
      default: 'Netaji Subhash Ground, Assam University Silchar',
    },
    dressCode: {
      type: String,
      default: 'Uniform No. 1 (Khaki Drill + Beret & Red Hackle + Polished DM Boots)',
    },
    kitInstructions: {
      type: String,
      default: 'Water bottle, polished belt & lineyard, crisp uniform turnout, trimmed haircut.',
    },
    refreshmentsPlan: {
      type: String,
      default: 'Official breakfast & energy refreshment arranged at AUS-NCC Platoon HQ.',
    },
    agenda: [
      {
        type: String,
      },
    ],
    roleQuotas: [
      {
        roleName: { type: String, required: true },
        neededStrength: { type: Number, default: 1 },
      },
    ],
    availableRoles: [
      {
        type: String,
      },
    ],
    volunteers: [volunteerSchema],
    emailMilestones: {
      '3AB': {
        first: { type: Boolean, default: false },
        half: { type: Boolean, default: false },
        complete: { type: Boolean, default: false },
      },
      '62AB': {
        first: { type: Boolean, default: false },
        half: { type: Boolean, default: false },
        complete: { type: Boolean, default: false },
      },
    },
    votingOpen: {
      type: Boolean,
      default: false,
    },
    votingDeadline: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['draft', 'approved_published', 'completed', 'cancelled'],
      default: 'draft',
      index: true,
    },
    aiPlanData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    dossier: {
      turnoutSD: { type: Number, default: 0 },
      turnoutSW: { type: Number, default: 0 },
      totalTurnout: { type: Number, default: 0 },
      dignitaries: [{ type: String }],
      impactMetrics: [{ type: String }],
      photos: [{ type: String }],
      momentsLink: { type: String, default: '' },
      summary: { type: String, default: '' },
      completedAt: { type: Date },
      completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    approvedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: 'event_notices',
  }
);

eventNoticeSchema.index({ unit: 1, date: 1 });
eventNoticeSchema.index({ unit: 1, status: 1 });

const EventNotice = mongoose.model('EventNotice', eventNoticeSchema);
module.exports = EventNotice;
