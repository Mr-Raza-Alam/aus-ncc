const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectDB } = require('../shared/db');
const User = require('../modules/users/users.model');

async function seedDemoCadets() {
  await connectDB();

  const salt = await bcrypt.genSalt(10);
  const defaultPassword = await bcrypt.hash('Cadet@123', salt);

  const demoCadets = [
    // 1. 2nd-Year SD Cadet (3 Assam Bn NCC)
    {
      regimentalNo: 'AS24SDA100202',
      name: 'Rahul Roy',
      email: 'rahul.roy@ausncc.in',
      phone: '9876543210',
      password: defaultPassword,
      unit: '3AB',
      department: 'Computer Science & Engineering',
      rank: 'Corporal',
      year: '2',
      roles: ['ncc-cdt'],
      attendancePercentage: 85.7,
      profileCompleted: true,
      mustChangePassword: false,
    },
    // 2. 2nd-Year SW Cadet (62 Assam Bn NCC)
    {
      regimentalNo: 'AS24SWA100203',
      name: 'Priya Sharma',
      email: 'priya.sharma@ausncc.in',
      phone: '9876543211',
      password: defaultPassword,
      unit: '62AB',
      department: 'Physics',
      rank: 'Sergeant',
      year: '2',
      roles: ['ncc-cdt'],
      attendancePercentage: 92.0,
      profileCompleted: true,
      mustChangePassword: false,
    },
  ];

  for (const cData of demoCadets) {
    const existing = await mongoose.model('User').findOne({
      $or: [{ regimentalNo: cData.regimentalNo }, { email: cData.email }],
    });

    if (existing) {
      existing.name = cData.name;
      existing.password = defaultPassword;
      existing.unit = cData.unit;
      existing.rank = cData.rank;
      existing.year = cData.year;
      existing.roles = cData.roles;
      existing.attendancePercentage = cData.attendancePercentage;
      existing.profileCompleted = true;
      existing.mustChangePassword = false;
      await existing.save();
      console.log(`Updated Cadet: ${cData.name} (${cData.regimentalNo}) in ${cData.unit}`);
    } else {
      await mongoose.model('User').create(cData);
      console.log(`Created Cadet: ${cData.name} (${cData.regimentalNo}) in ${cData.unit}`);
    }
  }

  process.exit(0);
}

seedDemoCadets().catch(err => {
  console.error('Seed Cadet error:', err);
  process.exit(1);
});
