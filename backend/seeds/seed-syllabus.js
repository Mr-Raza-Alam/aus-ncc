/**
 * backend/seeds/seed-syllabus.js
 *
 * Pre-seeds the 19 official DG NCC Army Wing Syllabus Subjects (13 Common + 6 Specialised)
 * and their curriculum topic slots into the `syllabus_subjects` collection.
 *
 * Safe to re-run anytime (deployment / university handover):
 * - Uses bulkWrite upsert for subject metadata
 * - Preserves already-uploaded r2Key, fileUrl, fileSizeKB, fileHash, updatedAt on existing slots
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const SyllabusSubject = require('../modules/learning/models/syllabusSubject.model');

const SYLLABUS_DATA = [
  // ── Category 1: Common Subjects (13) ─────────────────────────────
  {
    subjectCode: 'N',
    subjectName: 'NCC General',
    category: 'Common',
    order: 1,
    topics: [
      { topicCode: 'N_01', title: 'Aims, Objectives, and Organisation of NCC', targetYear: '1st Year' },
      { topicCode: 'N_02', title: 'History and Origin of NCC', targetYear: '1st Year' },
      { topicCode: 'N_03', title: 'Incentives of NCC', targetYear: '1st Year' },
      { topicCode: 'N_04', title: 'Duties of NCC Cadets', targetYear: '1st Year' },
      { topicCode: 'N_05', title: 'NCC Camps: Types and Conduct', targetYear: 'All Years' },
    ],
  },
  {
    subjectCode: 'NI',
    subjectName: 'National Integration and Awareness',
    category: 'Common',
    order: 2,
    topics: [
      { topicCode: 'NI_01', title: 'Religions, Culture, Traditions, and Customs of India', targetYear: '1st Year' },
      { topicCode: 'NI_02', title: 'National Integration: Importance and Necessity', targetYear: '1st Year' },
      { topicCode: 'NI_03', title: 'Freedom Struggle and Nationalist Movement in India', targetYear: '2nd Year' },
      { topicCode: 'NI_04', title: 'National Interests, Objectives, Threats, and Opportunities', targetYear: '2nd Year' },
      { topicCode: 'NI_05', title: 'Problems and Challenges of National Integration', targetYear: '2nd Year' },
      { topicCode: 'NI_06', title: 'Unity in Diversity and Role of NCC in Nation Building', targetYear: '3rd Year' },
      { topicCode: 'NI_07', title: 'Contribution of Youth in Nation Building', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'D',
    subjectName: 'Drill',
    category: 'Common',
    order: 3,
    topics: [
      { topicCode: 'D_01', title: 'Foot Drill', targetYear: '1st Year' },
      { topicCode: 'D_02', title: 'Drill with Arms', targetYear: '2nd Year' },
      { topicCode: 'D_03', title: 'Ceremonial Drill and Words of Command', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'WT',
    subjectName: 'Weapon Training',
    category: 'Common',
    order: 4,
    topics: [
      { topicCode: 'WT_01', title: 'Introduction and Characteristics of .22 Rifle', targetYear: '1st Year' },
      { topicCode: 'WT_02', title: 'Stripping, Assembling, Care, and Cleaning of .22 Rifle', targetYear: '1st Year' },
      { topicCode: 'WT_03', title: 'Loading, Cocking, and Unloading', targetYear: '1st Year' },
      { topicCode: 'WT_04', title: 'Lying Position, Holding, and Aiming', targetYear: '2nd Year' },
      { topicCode: 'WT_05', title: 'Trigger Control and Firing a Shot', targetYear: '2nd Year' },
      { topicCode: 'WT_06', title: 'Range Procedure and Safety Precautions', targetYear: '2nd Year' },
      { topicCode: 'WT_07', title: 'Theory of Group and Short-Range Firing', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'P',
    subjectName: 'Personality Development',
    category: 'Common',
    order: 5,
    topics: [
      { topicCode: 'P_01', title: 'Factors Affecting Personality Development', targetYear: '1st Year' },
      { topicCode: 'P_02', title: 'Self-Awareness, Empathy, Critical Thinking, and Decision Making', targetYear: '1st Year' },
      { topicCode: 'P_03', title: 'Communication Skills and Public Speaking', targetYear: '2nd Year' },
      { topicCode: 'P_04', title: 'Group Discussion, Coping with Stress and Emotions', targetYear: '2nd Year' },
      { topicCode: 'P_05', title: 'Mindset, Interpersonal Relations, and Teamwork', targetYear: '2nd Year' },
      { topicCode: 'P_06', title: 'Time Management and Civic Sense', targetYear: '3rd Year' },
      { topicCode: 'P_07', title: 'Career Counselling, SSB Procedure, and Interview Skills', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'LD',
    subjectName: 'Leadership Development',
    category: 'Common',
    order: 6,
    topics: [
      { topicCode: 'LD_01', title: 'Leadership Traits and Indicators', targetYear: '1st Year' },
      { topicCode: 'LD_02', title: 'Motivation, Moral Values, Ethics, and Honour Code', targetYear: '2nd Year' },
      { topicCode: 'LD_03', title: 'Case Studies of Great Leaders', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'DM',
    subjectName: 'Disaster Management',
    category: 'Common',
    order: 7,
    topics: [
      { topicCode: 'DM_01', title: 'Types of Disasters (Natural and Man-Made)', targetYear: '1st Year' },
      { topicCode: 'DM_02', title: 'Organisation (NDMA, NDRF, Civil Defence) and Role of NCC Cadets', targetYear: '1st Year' },
      { topicCode: 'DM_03', title: 'Essential Services and Assistance During Disasters', targetYear: '2nd Year' },
      { topicCode: 'DM_04', title: 'Fire Services and Fire Fighting', targetYear: '3rd Year' },
      { topicCode: 'DM_05', title: "Initiative Training, Organising Skills, Do's and Don'ts", targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'SS',
    subjectName: 'Social Service and Community Development',
    category: 'Common',
    order: 8,
    topics: [
      { topicCode: 'SS_01', title: 'Basics of Social Service and Rural Development Programmes', targetYear: '1st Year' },
      { topicCode: 'SS_02', title: 'Role of NGOs and Contribution of Youth', targetYear: '1st Year' },
      { topicCode: 'SS_03', title: 'Swachh Bharat Abhiyan', targetYear: '1st Year' },
      { topicCode: 'SS_04', title: 'Social Evils (Dowry, Drug Abuse, Trafficking, Corruption)', targetYear: '2nd Year' },
      { topicCode: 'SS_05', title: 'Government Initiatives and Community Awareness', targetYear: '2nd Year' },
      { topicCode: 'SS_06', title: 'Protection of Children and Women Safety', targetYear: '2nd Year' },
      { topicCode: 'SS_07', title: 'Road and Rail Travel Safety', targetYear: '2nd Year' },
      { topicCode: 'SS_08', title: 'Cyber and Mobile Security Awareness', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'HH',
    subjectName: 'Health and Hygiene',
    category: 'Common',
    order: 9,
    topics: [
      { topicCode: 'HH_01', title: 'Hygiene and Sanitation (Personal, Food, and Camp)', targetYear: '1st Year' },
      { topicCode: 'HH_02', title: 'First Aid in Common Medical Emergencies', targetYear: '2nd Year' },
      { topicCode: 'HH_03', title: 'Treatment and Care of Wounds and Fractures', targetYear: '2nd Year' },
      { topicCode: 'HH_04', title: 'Introduction to Yoga and Physical Exercises', targetYear: 'All Years' },
    ],
  },
  {
    subjectCode: 'ADV',
    subjectName: 'Adventure Training',
    category: 'Common',
    order: 10,
    topics: [
      { topicCode: 'ADV_01', title: 'Introduction to Adventure Activities', targetYear: '1st Year' },
      { topicCode: 'ADV_02', title: 'Safety Measures and Planning of Adventure Activities', targetYear: '2nd Year' },
    ],
  },
  {
    subjectCode: 'E',
    subjectName: 'Environmental Awareness and Conservation',
    category: 'Common',
    order: 11,
    topics: [
      { topicCode: 'E_01', title: 'Natural Resource Conservation (Water and Energy)', targetYear: '3rd Year' },
      { topicCode: 'E_02', title: 'Waste Management', targetYear: '3rd Year' },
      { topicCode: 'E_03', title: 'Pollution Control (Air, Water, Noise, Soil)', targetYear: '3rd Year' },
      { topicCode: 'E_04', title: 'Wildlife Conservation and Climate Change', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'OT',
    subjectName: 'Obstacle Training',
    category: 'Common',
    order: 12,
    topics: [
      { topicCode: 'OT_01', title: 'Introduction, Safety Measures, and Benefits of Obstacle Training', targetYear: '1st Year' },
      { topicCode: 'OT_02', title: 'Standard Obstacle Course (10 Obstacles)', targetYear: '2nd Year' },
    ],
  },
  {
    subjectCode: 'GA',
    subjectName: 'General Awareness',
    category: 'Common',
    order: 13,
    topics: [
      { topicCode: 'GA_01', title: 'Indian Geography, History, and Polity Basics', targetYear: 'All Years' },
      { topicCode: 'GA_02', title: 'Current Affairs, Defence Updates, and General Knowledge', targetYear: 'All Years' },
    ],
  },

  // ── Category 2: Specialised Subjects — Army Wing (6) ─────────────
  {
    subjectCode: 'AF',
    subjectName: 'Armed Forces',
    category: 'Specialised',
    order: 14,
    topics: [
      { topicCode: 'AF_01', title: 'Basic Organisation of the Indian Armed Forces (Army, Navy, Air Force)', targetYear: '1st Year' },
      { topicCode: 'AF_02', title: 'Organisation of the Indian Army (Commands, Corps, Divisions, Battalions)', targetYear: '1st Year' },
      { topicCode: 'AF_03', title: 'Fighting Arms and Supporting Arms / Services', targetYear: '2nd Year' },
      { topicCode: 'AF_04', title: 'Badges of Rank (Army, Navy, Air Force Equivalents)', targetYear: '2nd Year' },
      { topicCode: 'AF_05', title: 'Honours and Awards (Gallantry and Non-Gallantry)', targetYear: '2nd Year' },
      { topicCode: 'AF_06', title: 'Modes of Entry into the Indian Armed Forces', targetYear: '3rd Year' },
      { topicCode: 'AF_07', title: 'Central Armed Police Forces (CAPF) and State Police', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'MR',
    subjectName: 'Map Reading',
    category: 'Specialised',
    order: 15,
    topics: [
      { topicCode: 'MR_01', title: 'Introduction to Types of Maps and Conventional Signs', targetYear: '1st Year' },
      { topicCode: 'MR_02', title: 'Scales and Grid System (4-Figure, 6-Figure, 8-Figure GR)', targetYear: '1st Year' },
      { topicCode: 'MR_03', title: 'Topographical Forms and Technical Terms', targetYear: '1st Year' },
      { topicCode: 'MR_04', title: 'Relief, Contours, and Gradients', targetYear: '2nd Year' },
      { topicCode: 'MR_05', title: 'Cardinal Points, Types of North, and Magnetic Variation', targetYear: '2nd Year' },
      { topicCode: 'MR_06', title: 'Service Protractor, Prismatic Compass, and Their Uses', targetYear: '2nd Year' },
      { topicCode: 'MR_07', title: 'Bearing, Back Bearing, and Conversion', targetYear: '2nd Year' },
      { topicCode: 'MR_08', title: 'Setting a Map, Finding Own Position, and Night March Chart', targetYear: '3rd Year' },
      { topicCode: 'MR_09', title: 'Introduction to GPS', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'FCBC',
    subjectName: 'Field Craft and Battle Craft',
    category: 'Specialised',
    order: 16,
    topics: [
      { topicCode: 'FCBC_01', title: 'Introduction to Field Craft and Judging Distance', targetYear: '1st Year' },
      { topicCode: 'FCBC_02', title: 'Description of Ground, Landmarks, and Recognition of Targets', targetYear: '1st Year' },
      { topicCode: 'FCBC_03', title: 'Observation, Camouflage, and Concealment', targetYear: '2nd Year' },
      { topicCode: 'FCBC_04', title: 'Field Signals (Hand, Weapon, and Whistle)', targetYear: '2nd Year' },
      { topicCode: 'FCBC_05', title: 'Section Formations', targetYear: '3rd Year' },
      { topicCode: 'FCBC_06', title: 'Fire Control Orders, Fire and Movement', targetYear: '3rd Year' },
      { topicCode: 'FCBC_07', title: 'Knots, Lashings, and Stretchers', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'INF',
    subjectName: 'Introduction to Infantry Weapons and Equipment',
    category: 'Specialised',
    order: 17,
    topics: [
      { topicCode: 'INF_01', title: 'Characteristics of 5.56 mm INSAS Rifle', targetYear: '2nd Year' },
      { topicCode: 'INF_02', title: 'Organisation of an Infantry Battalion and Rifle Company', targetYear: '2nd Year' },
      { topicCode: 'INF_03', title: 'Characteristics of Company Support Weapons (84 mm RL, 51 mm Mortar, MMG, ATGM, Grenade)', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'MH',
    subjectName: 'Military History',
    category: 'Specialised',
    order: 18,
    topics: [
      { topicCode: 'MH_01', title: 'Biographies of Renowned Military Generals', targetYear: '2nd Year' },
      { topicCode: 'MH_02', title: 'Indian Army War Heroes (Param Vir Chakra Awardees)', targetYear: '2nd Year' },
      { topicCode: 'MH_03', title: 'Study of Major Wars: Indo-Pak (1947–48, 1965, 1971) and Kargil War (1999)', targetYear: '3rd Year' },
    ],
  },
  {
    subjectCode: 'COM',
    subjectName: 'Communication',
    category: 'Specialised',
    order: 19,
    topics: [
      { topicCode: 'COM_01', title: 'Importance and Basic Principles of Communication', targetYear: '1st Year' },
      { topicCode: 'COM_02', title: 'Types of Communication (Line, Radio, Visual)', targetYear: '2nd Year' },
      { topicCode: 'COM_03', title: 'Characteristics of Wireless Technology and Radio Telephony (RT) Procedure', targetYear: '2nd Year' },
      { topicCode: 'COM_04', title: 'Latest Trends and Developments in Military Communication', targetYear: '3rd Year' },
    ],
  },
];

async function seedSyllabus(shouldDisconnect = false) {
  if (mongoose.connection.readyState === 0) {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/aus-ncc';
    await mongoose.connect(uri);
    console.log('[INFO] Connected to MongoDB for syllabus seeding');
  }

  // 1. Upsert all 19 subject shells without overwriting existing uploaded topic slots
  const bulkOps = SYLLABUS_DATA.map((subj) => ({
    updateOne: {
      filter: { subjectCode: subj.subjectCode },
      update: {
        $set: {
          subjectName: subj.subjectName,
          category: subj.category,
          order: subj.order,
        },
        $setOnInsert: {
          topics: subj.topics.map((t) => ({
            ...t,
            r2Key: null,
            fileUrl: null,
            fileName: null,
            fileSizeKB: 0,
            fileHash: null,
            isCustom: false,
            uploadedBy: null,
            updatedAt: null,
          })),
        },
      },
      upsert: true,
    },
  }));

  await SyllabusSubject.bulkWrite(bulkOps);

  // 2. Append any newly added pre-seeded topicCodes to existing subjects without touching existing uploads
  for (const subj of SYLLABUS_DATA) {
    const doc = await SyllabusSubject.findOne({ subjectCode: subj.subjectCode });
    if (!doc) continue;
    const existingCodes = new Set(doc.topics.map((t) => t.topicCode));
    let added = 0;
    for (const t of subj.topics) {
      if (!existingCodes.has(t.topicCode)) {
        doc.topics.push({
          ...t,
          r2Key: null,
          fileUrl: null,
          fileName: null,
          fileSizeKB: 0,
          fileHash: null,
          isCustom: false,
          uploadedBy: null,
          updatedAt: null,
        });
        added++;
      }
    }
    if (added > 0) await doc.save();
  }

  const totalSubjects = await SyllabusSubject.countDocuments();
  console.log(`[SEED] Syllabus seeding complete. ${totalSubjects} subjects synced.`);

  if (shouldDisconnect) {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seedSyllabus(true).catch((err) => {
    console.error('[ERROR] Syllabus seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seedSyllabus, SYLLABUS_DATA };
