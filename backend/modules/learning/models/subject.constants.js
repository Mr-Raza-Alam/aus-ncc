// DG NCC Official Syllabus Taxonomy for Army Wing (19 Subjects: 13 Common + 6 Specialised)
const SUBJECT_CATEGORIES = {
  COMMON: 'common',
  SPECIALISED: 'specialised',
};

const NCC_SUBJECTS = [
  // ── Category 1: Common Subjects (13 Subjects) ────────────────────
  {
    code: 'N',
    name: 'NCC General',
    category: 'common',
    order: 1,
    description: 'Aims, objectives, history, organisation, incentives, duties, and NCC camps.',
  },
  {
    code: 'NI',
    name: 'National Integration and Awareness',
    category: 'common',
    order: 2,
    description: 'Indian culture, freedom struggle, national interests, unity in diversity, nation building.',
  },
  {
    code: 'D',
    name: 'Drill',
    category: 'common',
    order: 3,
    description: 'Foot drill, drill with arms, ceremonial drill, and words of command.',
  },
  {
    code: 'WT',
    name: 'Weapon Training',
    category: 'common',
    order: 4,
    description: '.22 Rifle characteristics, stripping, loading, aiming, trigger control, range safety, grouping.',
  },
  {
    code: 'P',
    name: 'Personality Development',
    category: 'common',
    order: 5,
    description: 'Self-awareness, communication, stress management, teamwork, SSB & interview skills.',
  },
  {
    code: 'LD',
    name: 'Leadership Development',
    category: 'common',
    order: 6,
    description: 'Leadership traits, motivation, ethics, honour code, and biographies of great leaders.',
  },
  {
    code: 'DM',
    name: 'Disaster Management',
    category: 'common',
    order: 7,
    description: 'Natural/man-made disasters, NDMA/NDRF/Civil Defence, essential services, fire fighting.',
  },
  {
    code: 'SS',
    name: 'Social Service and Community Development',
    category: 'common',
    order: 8,
    description: 'Rural development, NGOs, Swachh Bharat, social evils, safety & cyber awareness.',
  },
  {
    code: 'HH',
    name: 'Health and Hygiene',
    category: 'common',
    order: 9,
    description: 'Personal & camp hygiene, first aid, wounds & fractures, yoga and physical exercises.',
  },
  {
    code: 'ADV',
    name: 'Adventure Training',
    category: 'common',
    order: 10,
    description: 'Adventure activities, safety measures, and planning.',
  },
  {
    code: 'E',
    name: 'Environmental Awareness and Conservation',
    category: 'common',
    order: 11,
    description: 'Natural resource conservation, waste management, pollution control, climate change.',
  },
  {
    code: 'OT',
    name: 'Obstacle Training',
    category: 'common',
    order: 12,
    description: 'Safety measures, benefits, and standard 10-obstacle course.',
  },
  {
    code: 'GA',
    name: 'General Awareness',
    category: 'common',
    order: 13,
    description: 'Indian geography, history, polity basics, current affairs, and defence updates.',
  },

  // ── Category 2: Specialised Subjects — Army Wing (6 Subjects) ────
  {
    code: 'AF',
    name: 'Armed Forces',
    category: 'specialised',
    order: 14,
    description: 'Indian Armed Forces & Army organisation, ranks, awards, entry modes, CAPF & State Police.',
  },
  {
    code: 'MR',
    name: 'Map Reading',
    category: 'specialised',
    order: 15,
    description: 'Maps, conventional signs, grid system, contours, compass, bearing, night march, GPS.',
  },
  {
    code: 'FCBC',
    name: 'Field Craft and Battle Craft',
    category: 'specialised',
    order: 16,
    description: 'Judging distance, camouflage, field signals, section formations, fire control, knots.',
  },
  {
    code: 'INF',
    name: 'Introduction to Infantry Weapons and Equipment',
    category: 'specialised',
    order: 17,
    description: '5.56mm INSAS rifle, Infantry Battalion organisation, company support weapons.',
  },
  {
    code: 'MH',
    name: 'Military History',
    category: 'specialised',
    order: 18,
    description: 'Military generals, Param Vir Chakra awardees, Indo-Pak wars & Kargil War (1999).',
  },
  {
    code: 'COM',
    name: 'Communication',
    category: 'specialised',
    order: 19,
    description: 'Communication principles, line/radio/visual, RT procedure, modern military comms.',
  },
];

// Backward-compatible aliases from legacy 16-subject codes to canonical 19-subject codes
const SUBJECT_CODE_ALIASES = {
  NCC_GEN: 'N',
  NAT_INT: 'NI',
  DRILL: 'D',
  WEAPON: 'WT',
  LEAD: 'LD',
  DISASTER: 'DM',
  SOCIAL: 'SS',
  HEALTH: 'HH',
  ADVENTURE: 'ADV',
  ENVIR: 'E',
  ARMED_FORCES: 'AF',
  MAP_READING: 'MR',
  FC_BC: 'FCBC',
  INF_WEAPONS: 'INF',
  MIL_HISTORY: 'MH',
  COMMUNICATION: 'COM',
};

function normalizeSubjectCode(codeOrName) {
  if (!codeOrName) return '';
  const raw = String(codeOrName).trim();
  const upper = raw.toUpperCase();
  if (SUBJECT_CODE_ALIASES[upper]) return SUBJECT_CODE_ALIASES[upper];
  const byCode = NCC_SUBJECTS.find((s) => s.code === upper);
  if (byCode) return byCode.code;
  const byName = NCC_SUBJECTS.find((s) => s.name.toLowerCase() === raw.toLowerCase());
  if (byName) return byName.code;
  return raw;
}

function getSubjectMatchCodes(code) {
  const canonical = normalizeSubjectCode(code);
  const aliases = Object.entries(SUBJECT_CODE_ALIASES)
    .filter(([, target]) => target === canonical)
    .map(([legacy]) => legacy);
  return Array.from(new Set([canonical, ...aliases].filter(Boolean)));
}

module.exports = {
  SUBJECT_CATEGORIES,
  NCC_SUBJECTS,
  SUBJECT_CODE_ALIASES,
  normalizeSubjectCode,
  getSubjectMatchCodes,
};
