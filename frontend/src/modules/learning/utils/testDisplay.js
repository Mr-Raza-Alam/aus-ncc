// Canonical 19 DG NCC Army Wing subjects (matching backend subject.constants.js)
export const CANONICAL_SUBJECTS = [
  { code: 'N', name: 'NCC General' },
  { code: 'NI', name: 'National Integration and Awareness' },
  { code: 'D', name: 'Drill' },
  { code: 'WT', name: 'Weapon Training' },
  { code: 'P', name: 'Personality Development' },
  { code: 'LD', name: 'Leadership Development' },
  { code: 'DM', name: 'Disaster Management' },
  { code: 'SS', name: 'Social Service and Community Development' },
  { code: 'HH', name: 'Health and Hygiene' },
  { code: 'ADV', name: 'Adventure Training' },
  { code: 'E', name: 'Environmental Awareness and Conservation' },
  { code: 'OT', name: 'Obstacle Training' },
  { code: 'GA', name: 'General Awareness' },
  { code: 'AF', name: 'Armed Forces' },
  { code: 'MR', name: 'Map Reading' },
  { code: 'FCBC', name: 'Field Craft and Battle Craft' },
  { code: 'INF', name: 'Introduction to Infantry Weapons and Equipment' },
  { code: 'MH', name: 'Military History' },
  { code: 'COM', name: 'Communication' },
];

export const SUBJECT_NAME_BY_CODE = Object.fromEntries(
  CANONICAL_SUBJECTS.map((s) => [s.code, s.name])
);

const SUBJECT_CODE_BY_NAME = Object.fromEntries(
  CANONICAL_SUBJECTS.map((s) => [s.name.toLowerCase(), s.code])
);

const LEGACY_CODE_MAP = {
  NCC_GEN: 'N',
  GEN: 'N',
  NATIONAL_INT: 'NI',
  NAT_INT: 'NI',
  DRILL: 'D',
  WEAPON: 'WT',
  WEAPONS: 'WT',
  PERSONALITY: 'P',
  LEADERSHIP: 'LD',
  DISASTER: 'DM',
  SOCIAL: 'SS',
  HEALTH: 'HH',
  ADVENTURE: 'ADV',
  ENV: 'E',
  ENVIRONMENT: 'E',
  OBSTACLE: 'OT',
  GENERAL_AWARENESS: 'GA',
  ARMED_FORCES: 'AF',
  MAP: 'MR',
  MAP_READING: 'MR',
  FC_BC: 'FCBC',
  FC: 'FCBC',
  INFANTRY: 'INF',
  MILITARY_HISTORY: 'MH',
  COMM: 'COM',
  COMMUNICATION: 'COM',
};

export function normalizeSubjectCode(raw = '') {
  const val = String(raw || '').trim();
  if (!val) return '';
  const up = val.toUpperCase();
  if (SUBJECT_NAME_BY_CODE[up]) return up;
  if (LEGACY_CODE_MAP[up]) return LEGACY_CODE_MAP[up];
  const byName = SUBJECT_CODE_BY_NAME[val.toLowerCase()];
  if (byName) return byName;
  return up;
}

export function cleanTestTitle(str = '') {
  return String(str || '').replace(/\s*[—–]\s*/g, ': ').trim();
}

export function getShortBaseTitle(rawTitle = '') {
  return cleanTestTitle(rawTitle)
    .replace(/^(?:B-Certificate|C-Certificate|1st Year|General NCC)\s+/i, '')
    .replace(/\s+(?:Mock Test|Assessment Test)$/i, '')
    .replace(/^(?:Mock Test|Assessment Test):\s*/i, '')
    .trim();
}

/**
 * Resolves a test's canonical scope: 'full' | 'cluster' | 'single'
 * along with deduplicated canonical subject codes and full subject names.
 */
export function resolveTestScope(test = {}) {
  const titleText = String(test.title || test.testTitle || '');
  const subjText = String(test.subjectName || '');

  const rawCodes = Array.isArray(test.subjectCodes)
    ? test.subjectCodes.map(normalizeSubjectCode).filter((c) => c && c !== 'ALL')
    : [];
  const uniqueCodes = [...new Set(rawCodes)];

  if (uniqueCodes.length > 1) {
    return {
      mode: 'cluster',
      codes: uniqueCodes,
      names: uniqueCodes.map((c) => SUBJECT_NAME_BY_CODE[c] || c),
    };
  }

  const singleCode = normalizeSubjectCode(test.subjectCode);
  const looksFull =
    test.scopeMode === 'full' ||
    singleCode === 'ALL' ||
    /full\s*syllabus/i.test(subjText) ||
    /full\s*syllabus/i.test(titleText);

  if (looksFull && uniqueCodes.length === 0) {
    return { mode: 'full', codes: [], names: [] };
  }

  const resolvedCode =
    uniqueCodes[0] ||
    (singleCode && singleCode !== 'ALL' ? singleCode : '') ||
    normalizeSubjectCode(subjText);

  if (resolvedCode && SUBJECT_NAME_BY_CODE[resolvedCode]) {
    return {
      mode: 'single',
      codes: [resolvedCode],
      names: [SUBJECT_NAME_BY_CODE[resolvedCode]],
    };
  }

  // Fallback: check cluster text inside subjectName ("Modular Cluster: WEAPON, Drill, ...")
  if (/modular\s*cluster/i.test(subjText) || /modular\s*cluster/i.test(titleText)) {
    const parts = subjText
      .replace(/^modular\s*cluster:\s*/i, '')
      .split(',')
      .map((p) => normalizeSubjectCode(p))
      .filter((c) => c && c !== 'ALL');
    const uniq = [...new Set(parts)];
    if (uniq.length > 1) {
      return {
        mode: 'cluster',
        codes: uniq,
        names: uniq.map((c) => SUBJECT_NAME_BY_CODE[c] || c),
      };
    }
  }

  return {
    mode: looksFull ? 'full' : 'single',
    codes: resolvedCode && resolvedCode !== 'ALL' ? [resolvedCode] : [],
    names: resolvedCode && SUBJECT_NAME_BY_CODE[resolvedCode] ? [SUBJECT_NAME_BY_CODE[resolvedCode]] : [],
  };
}

/**
 * Computes clean "Set 1", "Set 2", ... suffixes for single-subject mocks
 * that share the exact same base label (ordered oldest -> newest).
 */
export function buildMockSetMap(mocks = []) {
  const groups = new Map();
  mocks.forEach((m) => {
    const scope = resolveTestScope(m);
    if (scope.mode !== 'single') return;
    const base = getShortBaseTitle(m.title) || scope.names[0] || 'Mock';
    const key = `${scope.codes[0] || ''}::${base.toLowerCase()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  });

  const setMap = new Map();
  groups.forEach((items) => {
    if (items.length <= 1) return;
    const sorted = [...items].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return ta - tb;
    });
    sorted.forEach((item, idx) => {
      setMap.set(String(item._id), `Set ${idx + 1}`);
    });
  });

  return setMap;
}

/**
 * Unified display formatter for Cadet Tests & My Results.
 * - Full syllabus -> plain "Full Syllabus" (no "(19)" suffix)
 * - Cluster (2+ subjects) -> "{N} Subjects" (clickable expand)
 * - Single subject -> short clean title + optional "Set N"
 */
export function getCadetTestDisplay(test = {}, setMap = null) {
  const scope = resolveTestScope(test);
  if (scope.mode === 'full') {
    return { mode: 'full', label: 'Full Syllabus', setTag: '', names: [], codes: [] };
  }
  if (scope.mode === 'cluster') {
    return {
      mode: 'cluster',
      label: `${scope.codes.length} Subjects`,
      setTag: '',
      names: scope.names,
      codes: scope.codes,
    };
  }
  const base = getShortBaseTitle(test.title || test.testTitle || '') || scope.names[0] || 'NCC Test';
  const idKey = String(test.testId || test._id || '');
  const setTag = setMap && idKey ? setMap.get(idKey) || '' : '';
  return {
    mode: 'single',
    label: base,
    setTag,
    names: scope.names,
    codes: scope.codes,
  };
}
