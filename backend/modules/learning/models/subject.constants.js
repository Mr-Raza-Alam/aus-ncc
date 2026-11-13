// DG NCC Official Syllabus Taxonomy for Army Wing
const SUBJECT_CATEGORIES = {
  COMMON: 'common',
  SPECIALISED: 'specialised',
};

const NCC_SUBJECTS = [
  // ── Part I: Common Subjects ──────────────────────────────────────
  {
    code: 'NCC_GEN',
    name: 'NCC General & Organisation',
    category: 'common',
    description: 'History, aims, motto, organisation of NCC and training curriculum.',
  },
  {
    code: 'NAT_INT',
    name: 'National Integration & Awareness',
    category: 'common',
    description: 'Indian culture, heritage, national leaders, unity in diversity.',
  },
  {
    code: 'DRILL',
    name: 'Foot Drill & Arms Drill',
    category: 'common',
    description: 'Foot drill, ceremonial drill, words of command, salute, guard of honour.',
  },
  {
    code: 'WEAPON',
    name: 'Weapon Training (WT)',
    category: 'common',
    description: '.22 Deluxe Rifle, 7.62mm SLR, LMG, loading, aiming, firing positions.',
  },
  {
    code: 'LEAD',
    name: 'Personality Development & Leadership',
    category: 'common',
    description: 'Leadership traits, communication skills, values, ethics and discipline.',
  },
  {
    code: 'DISASTER',
    name: 'Disaster Management & Civil Defense',
    category: 'common',
    description: 'Natural & man-made disasters, rescue, fire fighting, civil defense roles.',
  },
  {
    code: 'SOCIAL',
    name: 'Social Service & Community Development',
    category: 'common',
    description: 'Tree plantation, blood donation, Swachh Bharat, social initiatives.',
  },
  {
    code: 'HEALTH',
    name: 'Health, Hygiene & First Aid',
    category: 'common',
    description: 'Camp hygiene, sanitation, wounds, bandaging, CPR, medical emergency.',
  },
  {
    code: 'ADVENTURE',
    name: 'Adventure Training & Obstacle Course',
    category: 'common',
    description: 'Trekking, parasailing, obstacle course (clearance of 10 obstacles).',
  },
  {
    code: 'ENVIR',
    name: 'Environment Awareness & Conservation',
    category: 'common',
    description: 'Pollution control, forest conservation, wildlife protection.',
  },

  // ── Part II: Specialised Army Wing Subjects ──────────────────────
  {
    code: 'ARMED_FORCES',
    name: 'Armed Forces & Military Structure',
    category: 'specialised',
    description: 'Command hierarchy, Indian Army regiments, ranks, badges and insignia.',
  },
  {
    code: 'MAP_READING',
    name: 'Map Reading (MR)',
    category: 'specialised',
    description: 'Conventional signs, scale, grid references, compass, service protractor.',
  },
  {
    code: 'FC_BC',
    name: 'Field Craft & Battle Craft (FC & BC)',
    category: 'specialised',
    description: 'Judging distance, field signals, section formations, camouflage & concealment.',
  },
  {
    code: 'INF_WEAPONS',
    name: 'Infantry Weapons & Equipment',
    category: 'specialised',
    description: '5.56mm INSAS rifle, 84mm Rocket Launcher, mortars, grenades, platoon weapons.',
  },
  {
    code: 'MIL_HISTORY',
    name: 'Military History',
    category: 'specialised',
    description: 'Indo-Pak wars (1965, 1971), Kargil war (1999), Param Vir Chakra heroes.',
  },
  {
    code: 'COMMUNICATION',
    name: 'Field Communication & Radio',
    category: 'specialised',
    description: 'Radio telephony (RT), walkie-talkie procedures, military call signs, cipher.',
  },
];

module.exports = {
  SUBJECT_CATEGORIES,
  NCC_SUBJECTS,
};

