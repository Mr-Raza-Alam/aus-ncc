const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const Vendor = require('../modules/users/vendor.model');
const { connectDB } = require('../shared/db');

async function seedVendors() {
  await connectDB();

  const salt = await bcrypt.genSalt(10);
  const defaultPassword = await bcrypt.hash('Vendor@123', salt);

  const demoVendors = [
    // 1. Dedicated Vendor for 3 Assam Bn NCC (SD & SW)
    {
      unit: '3AB',
      name: 'Rameshwar Nath',
      email: 'vendor.3ab@aus.ac.in',
      mobile: '9435011223',
      password: defaultPassword,
      canteen: 'Annapurna Hotel & Refreshments',
      registration: 'TR-AU-9821',
      address: 'AU Main Gate Commercial Complex, Silchar',
      aadhaarNo: '234567890123',
      aadhaarProofUrl: '/glimpses/ncc_pic12.jpeg',
      account: '39482019482',
      ifsc: 'SBIN0000123',
      bank: 'State Bank of India, AU Branch',
      isOnboarded: true,
      status: 'active',
      payments: [
        {
          date: '2026-11-08',
          amount: 1296,
          reference: 'SBI92837410294',
          proofUrl: '/glimpses/ncc_pic1.jpeg',
        },
      ],
    },
    // 2. Dedicated Vendor for 62 Assam Bn NCC (SW Only)
    {
      unit: '62AB',
      name: 'Debabrata Das',
      email: 'vendor.62ab@aus.ac.in',
      mobile: '9864044556',
      password: defaultPassword,
      canteen: 'Maa Kali Canteen & Bakery',
      registration: 'TR-AU-6201',
      address: 'Near Sports Complex Ground, Assam University, Silchar',
      aadhaarNo: '987654321098',
      aadhaarProofUrl: '/glimpses/ncc_pic7.jpeg',
      account: '58492018471',
      ifsc: 'PUNB0024800',
      bank: 'Punjab National Bank, Silchar Town',
      isOnboarded: true,
      status: 'active',
      payments: [
        {
          date: '2026-11-08',
          amount: 900,
          reference: 'PNB82910384721',
          proofUrl: '/glimpses/ncc_pic7.jpeg',
        },
      ],
    },
  ];

  for (const vData of demoVendors) {
    const existing = await Vendor.findOne({
      $or: [{ registration: vData.registration }, { mobile: vData.mobile }],
    });

    if (existing) {
      existing.unit = vData.unit;
      existing.name = vData.name;
      existing.email = vData.email;
      existing.canteen = vData.canteen;
      existing.password = defaultPassword;
      existing.aadhaarNo = vData.aadhaarNo;
      existing.isOnboarded = true;
      existing.payments = vData.payments;
      await existing.save();
      console.log(`Updated Vendor for ${vData.unit}: ${vData.canteen} (${vData.registration})`);
    } else {
      const created = await Vendor.create(vData);
      console.log(`Created Vendor for ${vData.unit}: ${vData.canteen} (${vData.registration})`);
    }
  }

  process.exit(0);
}

seedVendors().catch(err => {
  console.error('Seed error:', err);
  process.exit(1);
});
