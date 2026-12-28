const mongoose = require('mongoose');

const vendorRefreshmentReportSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      enum: ['3AB', '62AB'],
      required: true,
      index: true,
    },
    date: { type: Date, required: true },
    time: { type: String, default: '09:15 AM', trim: true },
    billAmount: { type: Number, required: true, min: 0 },
    suppliedItems: { type: String, required: true, trim: true },
    billProofUrl: { type: String, default: '', trim: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
  },
  {
    timestamps: true,
    collection: 'vendor_refreshment_reports',
  }
);

vendorRefreshmentReportSchema.index({ unit: 1, date: -1, createdAt: -1 });

module.exports = mongoose.model('VendorRefreshmentReport', vendorRefreshmentReportSchema);
