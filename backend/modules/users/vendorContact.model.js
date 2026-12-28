const mongoose = require('mongoose');

const vendorContactSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      enum: ['3AB', '62AB'],
      required: true,
      index: true,
    },
    shopName: { type: String, required: true, trim: true },
    venue: { type: String, default: '', trim: true },
    ownerName: { type: String, default: '', trim: true },
    mobile: { type: String, default: '', trim: true },
    vendorStatus: {
      type: String,
      enum: ['active', 'backup'],
      default: 'backup',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
  },
  {
    timestamps: true,
    collection: 'vendor_contacts',
  }
);

vendorContactSchema.index({ unit: 1, createdAt: -1 });

module.exports = mongoose.model('VendorContact', vendorContactSchema);
