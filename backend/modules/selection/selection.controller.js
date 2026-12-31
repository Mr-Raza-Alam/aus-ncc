const selectionService = require('./selection.service');

// -------------------------------------------------------------
// CANDIDATE CONTROLLER HANDLERS
// -------------------------------------------------------------

async function sendCandidateRegisterOtp(req, res, next) {
  try {
    const { name, admissionNo, email, unit, cycleYear } = req.body;
    const result = await selectionService.sendCandidateRegistrationOtp({
      name,
      admissionNo,
      email,
      unit: unit || '3AB',
      cycleYear: cycleYear || '2026-2027',
    });
    res.status(200).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function registerCandidate(req, res, next) {
  try {
    const { name, admissionNo, email, dob, department, password, confirmPassword, otp, unit, cycleYear } =
      req.body;

    const result = await selectionService.registerApplicant({
      name,
      admissionNo,
      email,
      dob,
      department,
      password,
      confirmPassword,
      otp,
      unit: unit || '3AB',
      cycleYear: cycleYear || '2026-2027',
    });

    res.status(201).json({
      success: true,
      message: 'Registration successful! Proceed to onboarding to generate your Chest Number.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function loginCandidate(req, res, next) {
  try {
    const { identifier, password, unit, cycleYear } = req.body;
    const result = await selectionService.loginApplicant({
      identifier,
      password,
      unit: unit || '3AB',
      cycleYear: cycleYear || '2026-2027',
    });

    res.json({
      success: true,
      message: 'Login successful.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function verifyCandidateForgotPassword(req, res) {
  try {
    const { identifier, dob, unit, cycleYear } = req.body;
    const result = await selectionService.verifyCandidateForReset({
      identifier,
      dob,
      unit: unit || '3AB',
      cycleYear: cycleYear || '2026-2027',
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      field: err.field || null,
      message: err.message,
    });
  }
}

async function resetCandidatePassword(req, res) {
  try {
    const { resetToken, identifier, dob, newPassword, unit, cycleYear } = req.body;
    const result = resetToken
      ? await selectionService.resetCandidatePasswordWithToken({ resetToken, newPassword })
      : await selectionService.resetCandidatePassword({
          identifier,
          dob,
          newPassword,
          unit: unit || '3AB',
          cycleYear: cycleYear || '2026-2027',
        });

    res.json({
      success: true,
      message: result.message,
      data: result.unit ? { unit: result.unit } : undefined,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      field: err.field || null,
      message: err.message,
    });
  }
}

async function completeCandidateOnboarding(req, res, next) {
  try {
    const applicantId = req.applicant._id;
    const { gender, dob, bloodGroup, guardianPhone } = req.body;

    const updated = await selectionService.completeOnboarding(applicantId, {
      gender,
      dob,
      bloodGroup,
      guardianPhone,
    });

    res.json({
      success: true,
      message: `Onboarding complete! Assigned Chest Number: ${updated.chestNo}`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

async function getCandidateProfile(req, res, next) {
  try {
    const applicantId = req.applicant._id;
    const data = await selectionService.getApplicantProfile(applicantId);

    res.json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function submitCadetRegimentalNo(req, res, next) {
  try {
    const applicantId = req.applicant._id;
    const { regimentalNo } = req.body;

    const result = await selectionService.submitRegimentalNo(applicantId, {
      regimentalNo,
    });

    res.json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

// -------------------------------------------------------------
// ADMIN / OFFICER COMMAND CONTROLLER HANDLERS
// -------------------------------------------------------------

async function getSelectionOverview(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.query.unit || '3AB';
    const cycleYear = req.query.cycleYear || '2026-2027';

    const stats = await selectionService.getSelectionStats(unit, cycleYear);

    res.json({
      success: true,
      data: stats,
    });
  } catch (err) {
    next(err);
  }
}

async function listApplicants(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.query.unit || '3AB';
    const cycleYear = req.query.cycleYear || '2026-2027';
    const { wing, status, search, sort } = req.query;

    const applicants = await selectionService.getApplicants({
      unit,
      cycleYear,
      wing,
      status,
      search,
      sort,
    });

    res.json({
      success: true,
      data: applicants,
      count: applicants.length,
    });
  } catch (err) {
    next(err);
  }
}

async function saveScore(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { applicantId } = req.params;
    const { round, scoreData } = req.body;

    const updated = await selectionService.saveApplicantRoundScore(
      applicantId,
      { round, scoreData },
      req.user,
      unit
    );

    res.json({
      success: true,
      message: `Score saved for ${round.toUpperCase()}.`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

async function batchSaveScores(req, res, next) {
  try {
    const unit = req.effectiveUnit || '3AB';
    const cycleYear = req.body.cycleYear || '2026-2027';
    const { round, entries } = req.body;

    const result = await selectionService.batchSaveRoundScores(
      { round, entries, unit, cycleYear },
      req.user
    );

    res.json({
      success: true,
      message: `Batch scores saved for ${result.updatedCount} candidates in ${round.toUpperCase()}.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { applicantId } = req.params;
    const { status } = req.body;

    const updated = await selectionService.updateApplicantStatus(
      applicantId,
      { status },
      req.user,
      unit
    );

    res.json({
      success: true,
      message: `Candidate status updated to "${status}".`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

async function notifyStatusEmails(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.body?.unit || '3AB';
    const { cycleYear = '2026-2027', statuses = [] } = req.body || {};
    const data = await selectionService.notifyApplicantsStatus(
      { unit, cycleYear, statuses },
      req.user
    );
    res.json({
      success: true,
      message: `Status emails sent: ${data.totalSent} delivered${data.totalSkipped ? `, ${data.totalSkipped} skipped` : ''}.`,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function togglePhysicalVerification(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { applicantId } = req.params;
    const { received } = req.body;

    const updated = await selectionService.togglePhysicalFormSubmitted(
      applicantId,
      { received },
      req.user,
      unit
    );

    res.json({
      success: true,
      message: `Physical form status updated to: ${received ? 'Received' : 'Pending'}`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

async function toggleUnitForwarded(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { applicantId } = req.params;
    const { forwarded } = req.body;

    const updated = await selectionService.togglePhysicalFormForwarded(
      applicantId,
      { forwarded },
      req.user,
      unit
    );

    res.json({
      success: true,
      message: `Dossier forwarded status updated to: ${forwarded ? 'Forwarded' : 'Pending'}`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

async function bulkTogglePhysicalVerification(req, res, next) {
  try {
    const unit = req.effectiveUnit || '3AB';
    const { applicantIds, received } = req.body;
    const data = await selectionService.bulkTogglePhysicalFormSubmitted(
      { unit, applicantIds, received },
      req.user
    );
    res.json({
      success: true,
      message: `Updated Form Received status for ${applicantIds?.length || 0} candidate(s).`,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function bulkToggleUnitForwarded(req, res, next) {
  try {
    const unit = req.effectiveUnit || '3AB';
    const { applicantIds, forwarded } = req.body;
    const data = await selectionService.bulkTogglePhysicalFormForwarded(
      { unit, applicantIds, forwarded },
      req.user
    );
    res.json({
      success: true,
      message: `Updated Bn Forwarded status for ${applicantIds?.length || 0} candidate(s).`,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getPublicSettings(req, res, next) {
  try {
    const unit = req.query.unit || '3AB';
    const cycleYear = req.query.cycleYear || '2026-2027';

    const data = await selectionService.getPublicSettings(unit, cycleYear);

    res.json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getSettings(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.query.unit || '3AB';
    const cycleYear = req.query.cycleYear || '2026-2027';

    const settings = await selectionService.getSelectionSettings(unit, cycleYear);

    res.json({
      success: true,
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const unit = req.effectiveUnit || '3AB';
    const cycleYear = req.body.cycleYear || '2026-2027';

    const settings = await selectionService.updateSelectionSettings(
      unit,
      cycleYear,
      req.body,
      req.user
    );

    res.json({
      success: true,
      message: 'Selection cycle settings updated successfully.',
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}

async function uploadEnrollmentPdf(req, res, next) {
  try {
    if (!req.file) {
      const err = new Error('No PDF file uploaded.');
      err.statusCode = 400;
      throw err;
    }

    const unit = req.effectiveUnit || '3AB';
    const cycleYear = req.body.cycleYear || '2026-2027';

    const result = await selectionService.uploadEnrollmentFormPdf(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype,
      unit,
      cycleYear,
      req.user
    );

    res.json({
      success: true,
      message: 'Enrollment PDF form uploaded and published to candidates.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function exportMeritCsv(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.query.unit || '3AB';
    const cycleYear = req.query.cycleYear || '2026-2027';
    const { wing, status } = req.query;

    const applicants = await selectionService.getApplicants({
      unit,
      cycleYear,
      wing,
      status,
    });

    const headers = [
      'Rank',
      'Chest No',
      'Name',
      'Wing',
      'Admission No',
      'Department',
      'Status',
      'R1 (Physical)',
      'R2 (Written)',
      'R3 (Interview)',
      'Total Merit Score',
      'Physical Form to SUO',
      'Forwarded to Unit',
      'Regimental No',
    ];

    const rows = applicants.map((app) => [
      app.calculatedRank || '',
      `"${app.chestNo || ''}"`,
      `"${app.name || ''}"`,
      app.wing || '',
      `"${app.admissionNo || ''}"`,
      `"${app.department || ''}"`,
      app.status || '',
      app.r1Physical?.totalScore ?? 0,
      app.r2Written?.marks ?? 0,
      app.r3Interview?.marks ?? 0,
      app.totalMeritScore ?? 0,
      app.physicalFormSubmittedToSUO ? 'YES' : 'NO',
      app.physicalFormForwardedToUnit ? 'YES' : 'NO',
      `"${app.regimentalNo || ''}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="AUS_NCC_Selection_Merit_${unit}_${cycleYear}.csv"`
    );
    res.send(csvContent);
  } catch (err) {
    next(err);
  }
}

// -------------------------------------------------------------
// PIPELINE 2: RANK SELECTION & PROMOTION CONTROLLERS
// -------------------------------------------------------------

async function listRankCandidates(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { cycleYear = '2026-2027', gender, search } = req.query;
    const result = await selectionService.getRankCandidates({ unit, cycleYear, gender, search });
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function syncRankCandidates(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { cycleYear = '2026-2027' } = req.body || {};
    const result = await selectionService.syncRankCandidates(unit, cycleYear);
    res.json({
      success: true,
      message: '2nd-Year Cadets synchronized into Rank Selection pool successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function batchSaveRankScores(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { round, scores, cycleYear = '2026-2027' } = req.body || {};
    const result = await selectionService.batchSaveRankScores(
      { round, scores, unit, cycleYear },
      req.user
    );
    res.json({
      success: true,
      message: `Round ${round.toUpperCase()} scores saved successfully!`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function saveRankAllocations(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { allocations, cycleYear = '2026-2027' } = req.body || {};
    const result = await selectionService.saveRankAllocations(
      { allocations, unit, cycleYear },
      req.user
    );
    res.json({
      success: true,
      message: 'Rank allocations and past achievements saved successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function promulgateRankDecisions(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { cycleYear = '2026-2027', notifyByEmail = false } = req.body || {};
    const result = await selectionService.promulgateRanks(
      { unit, cycleYear, notifyByEmail: Boolean(notifyByEmail) },
      req.user
    );
    res.json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function listThirdYearRankCadets(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.query.unit || '3AB';
    const { search = '' } = req.query;
    const data = await selectionService.getThirdYearRankCadets({ unit, search });
    res.json({ success: true, count: data.length, data });
  } catch (err) {
    next(err);
  }
}

async function promulgateThirdYearRanks(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.body?.unit || '3AB';
    const { updates = [], notifyByEmail = false } = req.body || {};
    const result = await selectionService.promulgateThirdYearRanks(
      { unit, updates, notifyByEmail: Boolean(notifyByEmail) },
      req.user
    );
    res.json({
      success: true,
      message: `${result.updatedCount} 3rd-year rank(s) updated in Central Cadet Directory.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function updatePipeline2Settings(req, res, next) {
  try {
    const unit = req.effectiveUnit || req.user?.unit || '3AB';
    const { cycleYear = '2026-2027' } = req.query;
    const result = await selectionService.updatePipeline2Settings(
      unit,
      cycleYear,
      req.body,
      req.user
    );
    res.json({
      success: true,
      message: 'Pipeline 2 configuration saved successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  // Candidate
  sendCandidateRegisterOtp,
  registerCandidate,
  loginCandidate,
  verifyCandidateForgotPassword,
  resetCandidatePassword,
  completeCandidateOnboarding,
  getCandidateProfile,
  submitCadetRegimentalNo,

  // Admin & Public (Pipeline 1)
  getPublicSettings,
  getSelectionOverview,
  listApplicants,
  saveScore,
  batchSaveScores,
  updateStatus,
  notifyStatusEmails,
  togglePhysicalVerification,
  toggleUnitForwarded,
  bulkTogglePhysicalVerification,
  bulkToggleUnitForwarded,
  getSettings,
  updateSettings,
  uploadEnrollmentPdf,
  exportMeritCsv,

  // Admin (Pipeline 2: Rank Selection)
  listRankCandidates,
  syncRankCandidates,
  batchSaveRankScores,
  saveRankAllocations,
  promulgateRankDecisions,
  listThirdYearRankCadets,
  promulgateThirdYearRanks,
  updatePipeline2Settings,
};

