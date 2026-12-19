const mongoose = require('mongoose');

const selectionSettingsSchema = new mongoose.Schema(
  {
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
    cadetBatch: {
      type: String,
      default: '2026-2029',
      trim: true,
    },
    totalVacancy: {
      type: Number,
      default: 50,
    },
    vacancies: {
      sd: { type: Number, default: 35 },
      sw: { type: Number, default: 15 },
    },
    // Configurable Running grades for Round 1 (F = Fail -> Physical score = 0)
    r1RunningStatuses: {
      type: [String],
      default: ['Ex', 'G', 'S', 'F'],
    },
    // Dynamic Physical Activities for Round 1 (numerical activities totaling 20 pts; Running is fixed status Ex/G/S/F)
    r1Activities: {
      type: [
        {
          id: { type: String, required: true },
          name: { type: String, required: true },
          maxScore: { type: Number, default: 10 },
        },
      ],
      default: [
        { id: 'act_pushups', name: 'Push-ups', maxScore: 10 },
        { id: 'act_situps', name: 'Chin-ups / Sit-ups', maxScore: 10 },
      ],
    },
    // Dynamic Max Marks for Round 2 and Round 3 (Pipeline 1)
    r2MaxMarks: {
      type: Number,
      default: 50,
    },
    r3MaxMarks: {
      type: Number,
      default: 50,
    },
    // Pipeline 2: Rank Selection Config (2nd Year Cadets)
    p2R1Activities: {
      type: [
        {
          id: { type: String, required: true },
          name: { type: String, required: true },
          maxScore: { type: Number, default: 25 },
        },
      ],
      default: [
        { id: 'p2_act_1', name: 'Drill Bearing & Turnout', maxScore: 40 },
        { id: 'p2_act_2', name: 'Physical Endurance / Run', maxScore: 30 },
        { id: 'p2_act_3', name: 'Command Voice & Words of Command', maxScore: 30 },
      ],
    },
    p2R2MaxMarks: {
      type: Number,
      default: 50,
    },
    p2Quota: {
      sd: {
        cpl: { type: Number, default: 1 },
        lcpl: { type: Number, default: 2 },
      },
      sw: {
        cpl: { type: Number, default: 1 },
        lcpl: { type: Number, default: 2 },
      },
    },
    isRegistrationOpen: {
      type: Boolean,
      default: true,
    },
    enrollmentFormUrl: {
      type: String,
      default: '',
      trim: true,
    },
    enrollmentFormName: {
      type: String,
      default: 'NCC_Enrollment_and_Medical_Fitness_Form_3AB.pdf',
    },
    nationalPortalUrl: {
      type: String,
      default: 'https://nccindia.gov.in/',
      trim: true,
    },
    guidelines: {
      type: String,
      default: 'Candidates must report in sports attire with water bottle and college ID card.',
    },
    // 3-milestone SUO email tracking flags (fires each milestone once per cycle)
    emailMilestones: {
      offlineForm: {
        first: { type: Boolean, default: false },
        half: { type: Boolean, default: false },
        complete: { type: Boolean, default: false },
      },
      regNoSubmitted: {
        first: { type: Boolean, default: false },
        half: { type: Boolean, default: false },
        complete: { type: Boolean, default: false },
      },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  {
    collection: 'selection_settings',
    timestamps: true,
  }
);

selectionSettingsSchema.index({ unit: 1, cycleYear: 1 }, { unique: true });

module.exports = mongoose.model('SelectionSettings', selectionSettingsSchema);

