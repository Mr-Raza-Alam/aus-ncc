const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const applicantSchema = new mongoose.Schema(
  {
    // Step 1: Registration fields
    name: {
      type: String,
      required: [true, 'Candidate full name is required.'],
      trim: true,
    },
    admissionNo: {
      type: String,
      required: [true, 'University Admission / Student ID is required.'],
      trim: true,
      uppercase: true,
    },
    email: {
      type: String,
      required: [true, 'Valid email address is required.'],
      trim: true,
      lowercase: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    department: {
      type: String,
      required: [true, 'Academic Department is required.'],
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      select: false,
    },

    // Institutional scope
    unit: {
      type: String,
      enum: ['3AB', '62AB'],
      default: '3AB',
      index: true,
    },
    cycleYear: {
      type: String,
      default: '2026-2027',
      index: true,
    },

    // Pipeline status
    status: {
      type: String,
      enum: ['registered', 'onboarded', 'selected', 'waiting_list', 'disqualified', 'enrolled'],
      default: 'registered',
      index: true,
    },

    // Step 2: Onboarding fields & Chest Number
    gender: {
      type: String,
      enum: ['M', 'F'],
      default: null,
    },
    wing: {
      type: String,
      enum: ['SD', 'SW'],
      default: null,
      index: true,
    },
    chestNo: {
      type: String,
      trim: true,
      uppercase: true,
      index: true,
    },
    dob: {
      type: Date,
      default: null,
    },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
      default: null,
    },
    guardianPhone: {
      type: String,
      trim: true,
      default: '',
    },

    // Single-Day Evaluation Scores
    r1Physical: {
      attended: { type: Boolean, default: false },
      runningGrade: {
        type: String,
        trim: true,
        default: '',
      },
      activityScores: {
        type: Map,
        of: Number,
        default: {},
      },
      totalScore: { type: Number, default: 0 },
      runTime: { type: String, default: '' },
      runScore: { type: Number, default: 0 },
      pushups: { type: Number, default: 0 },
      pushupsScore: { type: Number, default: 0 },
      chinups: { type: Number, default: 0 },
      chinupsScore: { type: Number, default: 0 },
      situps: { type: Number, default: 0 },
      situpsScore: { type: Number, default: 0 },
      evaluatorNote: { type: String, default: '' },
    },
    r2Written: {
      attended: { type: Boolean, default: false },
      marks: { type: Number, default: 0 },
      maxMarks: { type: Number, default: 50 },
      evaluatorNote: { type: String, default: '' },
    },
    r3Interview: {
      attended: { type: Boolean, default: false },
      marks: { type: Number, default: 0 },
      maxMarks: { type: Number, default: 50 },
      personalityBearing: { type: Number, default: 0 },
      communication: { type: Number, default: 0 },
      nccKnowledgeMotivation: { type: Number, default: 0 },
      evaluatorNote: { type: String, default: '' },
    },
    totalMeritScore: {
      type: Number,
      default: 0,
      index: true,
    },
    meritRank: {
      type: Number,
      default: null,
    },

    // Stage 5: Physical Verification & DG NCC Handshake
    physicalFormSubmittedToSUO: {
      type: Boolean,
      default: false,
    },
    physicalFormSubmittedAt: {
      type: Date,
      default: null,
    },
    physicalFormReceivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cadet',
      default: null,
    },
    physicalFormForwardedToUnit: {
      type: Boolean,
      default: false,
    },
    physicalFormForwardedAt: {
      type: Date,
      default: null,
    },
    regimentalNo: {
      type: String,
      trim: true,
      uppercase: true,
      index: true,
    },
    enrolledCadetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cadet',
      default: null,
    },
    enrolledAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'selection_applicants',
    timestamps: true,
  }
);

// Indexes
applicantSchema.index({ cycleYear: 1, unit: 1, admissionNo: 1 }, { unique: true });
applicantSchema.index({ cycleYear: 1, unit: 1, email: 1 }, { unique: true });
applicantSchema.index(
  { cycleYear: 1, unit: 1, chestNo: 1 },
  {
    unique: true,
    partialFilterExpression: { chestNo: { $type: 'string' } },
  }
);

// Pre-save password hashing and score summation
applicantSchema.pre('save', async function (next) {
  // Hash password if modified
  if (this.isModified('password') && this.password) {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
  }

  // Auto-calculate R1 total: dynamic activities map or legacy sub-scores
  // Running Grade 'F' (Fail) or Absent automatically zeroes Round 1 Physical score
  if (
    this.r1Physical?.attended === false ||
    /^f$/i.test(String(this.r1Physical?.runningGrade || '').trim())
  ) {
    this.r1Physical.totalScore = 0;
  } else if (this.r1Physical?.activityScores && this.r1Physical.activityScores instanceof Map && this.r1Physical.activityScores.size > 0) {
    let actSum = 0;
    for (const [, val] of this.r1Physical.activityScores.entries()) {
      actSum += Number(val || 0);
    }
    this.r1Physical.totalScore = actSum;
  } else if (this.r1Physical?.activityScores && typeof this.r1Physical.activityScores === 'object' && !(this.r1Physical.activityScores instanceof Map)) {
    let actSum = 0;
    for (const val of Object.values(this.r1Physical.activityScores)) {
      actSum += Number(val || 0);
    }
    this.r1Physical.totalScore = actSum;
  } else {
    const r1 = this.r1Physical || {};
    const calculatedR1 =
      Number(r1.runScore || 0) +
      Number(r1.pushupsScore || 0) +
      Number(r1.chinupsScore || 0) +
      Number(r1.situpsScore || 0);

    if (calculatedR1 > 0 && !this.isModified('r1Physical.totalScore')) {
      this.r1Physical.totalScore = calculatedR1;
    }
  }

  // Auto-calculate total merit score: R1 + R2 + R3
  const r1Score = this.r1Physical?.attended !== false ? Number(this.r1Physical?.totalScore || 0) : 0;
  const r2Score = this.r2Written?.attended !== false ? Number(this.r2Written?.marks || 0) : 0;
  const r3Score = this.r3Interview?.attended !== false ? Number(this.r3Interview?.marks || 0) : 0;
  this.totalMeritScore = r1Score + r2Score + r3Score;

  next();
});

// Compare password instance method
applicantSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('Applicant', applicantSchema);

