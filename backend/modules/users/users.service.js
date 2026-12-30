const Cadet = require('./cadet.model');
const Admin = require('./admin.model');
const CadetNote = require('./cadetNote.model');
const mongoose = require('mongoose');
const { parse } = require('csv-parse/sync');
const { sendCadetWelcomeEmail } = require('../../shared/mailer');
const { uploadFile } = require('../../shared/storage');

/**
 * Generates a default password from the cadet's date of birth (DDMMYYYY).
 * Falls back to a random 8-char string if no DOB is available.
 */
function defaultPasswordFromDOB(dob) {
  if (!dob) {
    return 'NCC' + Math.random().toString(36).slice(2, 10);
  }

  const d = new Date(dob);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}${mm}${yyyy}`;
}

/**
 * Create a single cadet. Auto-generates a DOB-based password when none
 * is provided and marks `mustChangePassword: true`.
 */
async function createUser(data) {
  if (!data.password) {
    data.password = defaultPasswordFromDOB(data.dob);
  }

  data.mustChangePassword = true;

  // If role is lead_admin or cto, save to Admin, otherwise Cadet
  const isOfficer = data.roles && (data.roles.includes('lead_admin') || data.roles.includes('cto'));
  const user = isOfficer ? await Admin.create(data) : await Cadet.create(data);
  return user;
}

/**
 * Paginated, searchable, filterable cadet list.
 */
async function getUsers(unitFilter = {}, query = {}) {
  const {
    page = 1,
    limit = 25,
    search = '',
    year,
    rank,
    status,
    sort = '-createdAt',
  } = query;

  const filter = { ...unitFilter };

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { regimentalNo: { $regex: escaped, $options: 'i' } },
      { department: { $regex: escaped, $options: 'i' } },
    ];
  }

  if (year !== undefined && year !== '') {
    filter.year = isNaN(Number(year)) ? year : Number(year);
  }
  if (rank) filter.rank = rank;
  if (status) filter.status = status;

  const skip = (Number(page) - 1) * Number(limit);

  const [users, total] = await Promise.all([
    Cadet.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    Cadet.countDocuments(filter),
  ]);

  return {
    users,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      pages: Math.ceil(total / Number(limit)),
    },
  };
}

/**
 * Fetch a single user by ObjectId (checks Admin first, then Cadet).
 */
async function getUserById(id) {
  let user = await Admin.findById(id).lean();
  if (!user) {
    user = await Cadet.findById(id).lean();
  }
  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }
  return user;
}

/**
 * Update a user. Blocks password updates through this path.
 */
async function updateUser(id, data) {
  delete data.password;

  let user = await Admin.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  }).lean();

  if (!user) {
    user = await Cadet.findByIdAndUpdate(id, data, {
      new: true,
      runValidators: true,
    }).lean();
  }

  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  return user;
}

/**
 * Soft-delete — sets the user status to 'suspended'.
 */
async function deactivateUser(id) {
  let user = await Admin.findByIdAndUpdate(
    id,
    { status: 'suspended' },
    { new: true }
  ).lean();

  if (!user) {
    user = await Cadet.findByIdAndUpdate(
      id,
      { status: 'suspended' },
      { new: true }
    ).lean();
  }

  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  return user;
}

/**
 * Bulk-import cadets from a CSV buffer into the Cadet collection.
 */
async function importCadetsFromCSV(csvBuffer, unit) {
  const records = parse(csvBuffer, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  const results = { created: 0, skipped: 0, errors: [] };

  for (const [index, row] of records.entries()) {
    try {
      const rowNum = index + 2;

      if (!row.name || !row.regimentalNo) {
        results.errors.push({ row: rowNum, message: 'Missing name or regimentalNo', data: row });
        results.skipped++;
        continue;
      }

      // Check for existing cadet with same unit + regimentalNo
      const existing = await Cadet.findOne({
        unit,
        regimentalNo: row.regimentalNo.trim(),
      });

      if (existing) {
        results.skipped++;
        continue;
      }

      const dob = row.dob ? new Date(row.dob) : undefined;
      const password = defaultPasswordFromDOB(dob);
      const yearVal = row.year ? (isNaN(Number(row.year)) ? row.year : Number(row.year)) : 1;

      await Cadet.create({
        name: row.name.trim(),
        regimentalNo: row.regimentalNo.trim(),
        department: row.department ? row.department.trim() : undefined,
        year: yearVal,
        rank: row.rank ? row.rank.trim() : 'Cadet',
        phone: row.phone ? row.phone.trim() : undefined,
        email: row.email ? row.email.trim().toLowerCase() : undefined,
        dob,
        password,
        unit,
        roles: ['ncc-cdt'],
        mustChangePassword: true,
        status: 'active',
      });

      results.created++;
    } catch (err) {
      results.errors.push({
        row: index + 2,
        message: err.message,
        data: row,
      });
    }
  }

  return results;
}

/**
 * Promote all cadets in a unit: 1→2, 2→3, 3→alumni.
 */
async function promoteAll(unit) {
  const thirdYear = await Cadet.updateMany(
    { unit, year: 3, status: 'active' },
    { $set: { year: 'alumni', status: 'alumni' } }
  );

  const secondYear = await Cadet.updateMany(
    { unit, year: 2, status: 'active' },
    { $set: { year: 3 } }
  );

  const firstYear = await Cadet.updateMany(
    { unit, year: 1, status: 'active' },
    { $set: { year: 2 } }
  );

  return {
    firstToSecond: firstYear.modifiedCount,
    secondToThird: secondYear.modifiedCount,
    thirdToAlumni: thirdYear.modifiedCount,
  };
}

/**
 * Preview promotion counts without executing.
 */
async function promotePreview(unit) {
  const [first, second, third] = await Promise.all([
    Cadet.countDocuments({ unit, year: 1, status: 'active' }),
    Cadet.countDocuments({ unit, year: 2, status: 'active' }),
    Cadet.countDocuments({ unit, year: 3, status: 'active' }),
  ]);

  return {
    firstToSecond: first,
    secondToThird: second,
    thirdToAlumni: third,
    totalAffected: first + second + third,
  };
}

/**
 * Update the authenticated cadet's own profile during onboarding.
 */
async function updateMyProfile(userId, profileData) {
  const allowed = [
    'phone',
    'email',
    'gender',
    'bloodGroup',
    'department',
    'admissionNo',
    'category',
    'state',
    'buddyNo',
    'dob',
    'emergencyContact',
  ];

  const update = {};
  for (const field of allowed) {
    if (profileData[field] !== undefined) {
      update[field] = profileData[field];
    }
  }

  const existingCadet = await Cadet.findById(userId).select('profileCompleted');
  const wasProfileCompleted = Boolean(existingCadet?.profileCompleted);

  update.profileCompleted = true;

  let user = await Cadet.findByIdAndUpdate(userId, update, {
    new: true,
    runValidators: true,
  });

  if (!user) {
    user = await Admin.findByIdAndUpdate(userId, update, {
      new: true,
      runValidators: true,
    });
  }

  if (!user) {
    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }

  // Await welcome email before returning so Vercel serverless does not freeze mid-send (non-fatal on error)
  if (existingCadet && !wasProfileCompleted && user.email) {
    try {
      await sendCadetWelcomeEmail({
        to: user.email,
        name: user.name,
        regimentalNo: user.regimentalNo,
        unit: user.unit,
        department: user.department,
      });
    } catch (mailErr) {
      console.error('[MAILER] Cadet welcome email failed (non-blocking):', mailErr.message);
    }
  }

  return user;
}

async function updateMyPhoto(userId, file) {
  if (!file || !file.buffer) {
    const error = new Error('Photo file is required.');
    error.statusCode = 400;
    throw error;
  }
  if (file.size > 1024 * 1024) {
    const error = new Error('Photo size must be 1 MB or less.');
    error.statusCode = 400;
    throw error;
  }

  const key = `avatars/${userId}.jpg`;
  const uploadedUrl = await uploadFile(
    file.buffer,
    key,
    file.mimetype || 'image/jpeg'
  );
  const photoUrl = uploadedUrl.startsWith('data:')
    ? uploadedUrl
    : `${uploadedUrl}?v=${Date.now()}`;

  let user = await Cadet.findByIdAndUpdate(
    userId,
    { $set: { photoUrl } },
    { new: true }
  );
  if (!user) {
    user = await Admin.findByIdAndUpdate(
      userId,
      { $set: { photoUrl } },
      { new: true }
    );
  }
  if (!user) {
    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }
  return user;
}

function getTodayISTString() {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function getMyNotes(userId) {
  return CadetNote.find({ userId })
    .sort({ pinned: -1, date: -1, createdAt: -1 })
    .limit(60)
    .lean();
}

async function createMyNote(user, payload = {}) {
  const learned = String(payload.learned || '').trim();
  const reflection = String(payload.reflection || '').trim();
  const rawDate = String(payload.date || '').trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayISTString();

  if (!learned) {
    const error = new Error('Please write what you learned today.');
    error.statusCode = 400;
    throw error;
  }
  if (learned.length > 500) {
    const error = new Error('Class learning note must be 500 characters or less.');
    error.statusCode = 400;
    throw error;
  }
  if (reflection.length > 500) {
    const error = new Error('Personal reflection must be 500 characters or less.');
    error.statusCode = 400;
    throw error;
  }

  return CadetNote.create({
    userId: user._id,
    unit: user.unit === '62AB' ? '62AB' : '3AB',
    date,
    learned,
    reflection,
  });
}

async function togglePinMyNote(userId, noteId) {
  if (!mongoose.Types.ObjectId.isValid(noteId)) {
    const error = new Error('Invalid note ID.');
    error.statusCode = 400;
    throw error;
  }
  const note = await CadetNote.findOne({ _id: noteId, userId });
  if (!note) {
    const error = new Error('Note not found.');
    error.statusCode = 404;
    throw error;
  }

  note.pinned = !note.pinned;
  await note.save();

  // Keep at most 7 pinned notes for the Home horizontal sticky-note track
  if (note.pinned) {
    const pinnedNotes = await CadetNote.find({ userId, pinned: true })
      .sort({ date: -1, createdAt: -1 })
      .select('_id');
    if (pinnedNotes.length > 7) {
      const toUnpin = pinnedNotes.slice(7).map((n) => n._id);
      await CadetNote.updateMany({ _id: { $in: toUnpin } }, { $set: { pinned: false } });
    }
  }

  return getMyNotes(userId);
}

async function deleteMyNote(userId, noteId) {
  if (!mongoose.Types.ObjectId.isValid(noteId)) {
    const error = new Error('Invalid note ID.');
    error.statusCode = 400;
    throw error;
  }
  const deleted = await CadetNote.findOneAndDelete({ _id: noteId, userId });
  if (!deleted) {
    const error = new Error('Note not found.');
    error.statusCode = 404;
    throw error;
  }
  return deleted;
}

module.exports = {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  updateMyProfile,
  updateMyPhoto,
  getMyNotes,
  createMyNote,
  togglePinMyNote,
  deleteMyNote,
  deactivateUser,
  importCadetsFromCSV,
  promoteAll,
  promotePreview,
};
