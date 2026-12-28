const mongoose = require('mongoose');

const vendorPaymentSchema = new mongoose.Schema({
  date: { type: String, required: true },
  time: { type: String, default: '' },
  amount: { type: Number, required: true },
  reference: { type: String, required: true },
  verified: { type: Boolean, default: false },
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
  verifiedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

const vendorSchema = new mongoose.Schema(
  {
    unit: { type: String, enum: ['3AB', '62AB'], required: true },
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    mobile: { type: String, required: true, trim: true },
    password: { type: String, required: true },
    
    // Onboarding fields
    canteen: { type: String, default: '' }, // Preferred over firm
    registration: { type: String, default: '' }, // Trade/Shop reg no. (unique vendor identifier)
    address: { type: String, default: '' },
    aadhaarNo: { type: String, default: '' }, // 12-digit Aadhaar Number for identity audit & password reset
    aadhaarProofUrl: { type: String, default: '' },
    account: { type: String, default: '' },
    ifsc: { type: String, default: '' },
    bank: { type: String, default: '' },
    
    isOnboarded: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'pending', 'suspended'], default: 'active' },
    
    // Payment credits from Unit
    payments: [vendorPaymentSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Vendor', vendorSchema);
