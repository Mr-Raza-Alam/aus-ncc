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
    vacancies: {
      sd: { type: Number, default: 35 },
      sw: { type: Number, default: 15 },
    },
    // Dynamic Physical Activities for Round 1
    r1Activities: {
      type: [
        {
          id: { type: String, required: true },
          name: { type: String, required: true },
          maxScore: { type: Number, default: 25 },
        },
      ],
      default: [
        { id: 'act_1', name: '1.6km Run', maxScore: 40 },
        { id: 'act_2', name: 'Push-ups', maxScore: 30 },
        { id: 'act_3', name: 'Chin-ups / Sit-ups', maxScore: 30 },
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
      default: 'https://nccauto.gov.in/enrolment',
      trim: true,
    },
    guidelines: {
      type: String,
      default: 'Candidates must report in sports attire with water bottle and college ID card.',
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

