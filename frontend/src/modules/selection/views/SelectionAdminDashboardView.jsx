import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import RankSelectionTab from './RankSelectionTab';
import Pagination from '../../../components/Pagination/Pagination';
import { formatDateIST } from '../../../shared/utils/dateTime';
import './SelectionAdminDashboardView.css';

const SELECTION_PAGE_SIZE = 10;

export default function SelectionAdminDashboardView({ initialWorkflow = 'intake' }) {
  const navigate = useNavigate();
  const location = useLocation();

  const isRankPath = location.pathname.includes('/selection/rank') || location.search.includes('tab=rank');
  const [mainTab, setMainTab] = useState(isRankPath ? 'rank' : initialWorkflow);

  useEffect(() => {
    if (location.pathname.includes('/selection/rank') || location.search.includes('tab=rank')) {
      setMainTab('rank');
    } else {
      setMainTab('intake');
    }
  }, [location.pathname, location.search]);

  const handleWorkflowChange = (tab) => {
    if (tab === mainTab) return;
    setMainTab(tab);
    if (tab === 'rank') {
      navigate('/dashboard/selection/rank');
    } else {
      navigate('/dashboard/selection');
    }
  };

  const [activeTab, setActiveTab] = useState('master'); // 'master' | 'r1' | 'r2' | 'r3' | 'settings'
  const [overview, setOverview] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  // Filters
  const [wingFilter, setWingFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, wingFilter, statusFilter, searchTerm]);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    totalVacancy: 50,
    cadetBatch: '2026-2029',
    isRegistrationOpen: true,
    nationalPortalUrl: 'https://nccindia.gov.in/',
    r1RunningStatuses: ['Ex', 'G', 'S', 'F'],
    r1Activities: [
      { id: 'act_pushups', name: 'Push-ups', maxScore: 10 },
      { id: 'act_situps', name: 'Chin-ups / Sit-ups', maxScore: 10 },
    ],
    r2MaxMarks: 50,
    r3MaxMarks: 50,
  });

  // Running status chip editor states
  const [editingStatusIdx, setEditingStatusIdx] = useState(null);
  const [editingStatusVal, setEditingStatusVal] = useState('');
  const [newRunningStatus, setNewRunningStatus] = useState('');

  const [pdfFile, setPdfFile] = useState(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const [syncingRank, setSyncingRank] = useState(false);
  const [rankRefreshKey, setRankRefreshKey] = useState(0);

  // CIS-01: Reusable opt-in status email checkboxes
  const [notifyStatuses, setNotifyStatuses] = useState({
    selected: false,
    waiting_list: false,
    disqualified: false,
  });
  const [sendingStatusMails, setSendingStatusMails] = useState(false);

  const handleSendStatusEmails = async () => {
    const chosen = Object.entries(notifyStatuses)
      .filter(([, checked]) => checked)
      .map(([k]) => k);
    if (chosen.length === 0) {
      setError('Tick at least one status checkbox (Selected, Waiting List, or Not Selected) first.');
      return;
    }
    const labelMap = {
      selected: 'Selected',
      waiting_list: 'Waiting List',
      disqualified: 'Not Selected',
    };
    const confirmed = window.confirm(
      `Send official enrollment status emails (BCC) for:\n• ${chosen.map((s) => labelMap[s]).join('\n• ')}?`
    );
    if (!confirmed) return;

    try {
      setSendingStatusMails(true);
      setError('');
      const res = await selectionApi.notifyApplicantsStatus({
        unit: '3AB',
        cycleYear: '2026-2027',
        statuses: chosen,
      });
      if (res.success) {
        showFeedback(res.message || 'Status emails dispatched.');
        setNotifyStatuses({ selected: false, waiting_list: false, disqualified: false });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send status emails.');
    } finally {
      setSendingStatusMails(false);
    }
  };

  // Sync 2nd-Year Cadets from Directory
  const handleSyncRankCadets = async () => {
    try {
      setSyncingRank(true);
      const res = await selectionApi.syncRankCandidates({ unit: '3AB', cycleYear: '2026-2027' });
      if (res.success) {
        showFeedback('2nd-Year Cadets successfully synchronized from Central Directory.');
        setRankRefreshKey((k) => k + 1);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to sync 2nd-year cadets.');
    } finally {
      setSyncingRank(false);
    }
  };

  // Score editing local drafts
  const [r1Drafts, setR1Drafts] = useState({});
  const [r2Drafts, setR2Drafts] = useState({});
  const [r3Drafts, setR3Drafts] = useState({});

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [overviewRes, applicantsRes, settingsRes] = await Promise.all([
        selectionApi.getOverview('3AB', '2026-2027'),
        selectionApi.getApplicants({
          unit: '3AB',
          cycleYear: '2026-2027',
          wing: wingFilter,
          status: statusFilter,
          search: searchTerm,
        }),
        selectionApi.getSettings('3AB', '2026-2027'),
      ]);

      if (overviewRes.success) setOverview(overviewRes.data);

      const rawActivities =
        settingsRes.data?.r1Activities && settingsRes.data.r1Activities.length > 0
          ? settingsRes.data.r1Activities.filter(
              (a) => a.id !== 'act_1' && !/^(1\.6\s*km\s*)?run(ning)?$/i.test(a.name?.trim() || '')
            )
          : [];

      const activeActivities =
        rawActivities.length > 0
          ? rawActivities
          : [
              { id: 'act_pushups', name: 'Push-ups', maxScore: 10 },
              { id: 'act_situps', name: 'Chin-ups / Sit-ups', maxScore: 10 },
            ];

      if (applicantsRes.success) {
        setApplicants(applicantsRes.data);

        // Prepopulate score drafts
        const r1 = {};
        const r2 = {};
        const r3 = {};

        applicantsRes.data.forEach((app) => {
          // Dynamic numerical activity score dictionary
          const actScores = {};
          activeActivities.forEach((act) => {
            let sc = 0;
            if (app.r1Physical?.activityScores && app.r1Physical.activityScores[act.id] !== undefined) {
              sc = Number(app.r1Physical.activityScores[act.id]);
            } else if (act.id === 'act_2' || act.id === 'act_pushups') {
              sc = Number(app.r1Physical?.pushupsScore || 0);
            } else if (act.id === 'act_3' || act.id === 'act_situps') {
              sc = Number(app.r1Physical?.chinupsScore || app.r1Physical?.situpsScore || 0);
            }
            actScores[act.id] = sc;
          });

          const isR1Attended =
            app.r1Physical?.attended !== undefined ? Boolean(app.r1Physical.attended) : false;
          const runningGrade = app.r1Physical?.runningGrade || '';

          let r1Total = 0;
          if (isR1Attended && !/^f$/i.test(runningGrade.trim())) {
            r1Total = Object.values(actScores).reduce((acc, v) => acc + Number(v || 0), 0);
            if (r1Total === 0 && app.r1Physical?.totalScore > 0) {
              r1Total = app.r1Physical.totalScore;
            }
          }

          r1[app._id] = {
            attended: isR1Attended,
            runningGrade,
            activityScores: actScores,
            totalScore: r1Total,
          };

          r2[app._id] = {
            attended: app.r2Written?.attended !== undefined ? Boolean(app.r2Written.attended) : false,
            marks: app.r2Written?.marks || 0,
          };

          r3[app._id] = {
            attended: app.r3Interview?.attended !== undefined ? Boolean(app.r3Interview.attended) : false,
            marks: app.r3Interview?.marks || 0,
          };
        });

        setR1Drafts(r1);
        setR2Drafts(r2);
        setR3Drafts(r3);
      }

      if (settingsRes.success && settingsRes.data) {
        const computedTotalVac =
          settingsRes.data.totalVacancy ??
          ((settingsRes.data.vacancies?.sd || 0) + (settingsRes.data.vacancies?.sw || 0) || 50);
        setSettingsForm({
          totalVacancy: computedTotalVac,
          cadetBatch: settingsRes.data.cadetBatch || '2026-2029',
          isRegistrationOpen: settingsRes.data.isRegistrationOpen ?? true,
          nationalPortalUrl:
            settingsRes.data.nationalPortalUrl || 'https://nccindia.gov.in/',
          r1RunningStatuses:
            Array.isArray(settingsRes.data.r1RunningStatuses) &&
            settingsRes.data.r1RunningStatuses.length > 0
              ? settingsRes.data.r1RunningStatuses
              : ['Ex', 'G', 'S', 'F'],
          r1Activities: activeActivities,
          r2MaxMarks: settingsRes.data.r2MaxMarks || 50,
          r3MaxMarks: settingsRes.data.r3MaxMarks || 50,
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load selection data.');
    } finally {
      setLoading(false);
    }
  }, [wingFilter, statusFilter, searchTerm]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const showFeedback = (msg) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage(''), 4500);
  };

  // CTO Status Update
  const handleStatusChange = async (applicantId, newStatus) => {
    try {
      const res = await selectionApi.updateApplicantStatus(applicantId, newStatus);
      if (res.success) {
        showFeedback(`Candidate status updated to "${newStatus}".`);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status.');
    }
  };

  // Physical Form Checkbox (SUO) - Single & Bulk
  const handleTogglePhysicalForm = async (applicantId, currentVal) => {
    try {
      const res = await selectionApi.togglePhysicalFormReceived(applicantId, !currentVal);
      if (res.success) {
        showFeedback(`Physical form receipt status updated.`);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update verification.');
    }
  };

  const handleBulkTogglePhysicalForm = async (checked) => {
    if (applicants.length === 0) return;
    try {
      const res = await selectionApi.bulkTogglePhysicalFormReceived(
        applicants.map((a) => a._id),
        checked
      );
      if (res.success) {
        showFeedback(
          `Marked Form Received as ${checked ? 'Yes' : 'Pending'} for ${applicants.length} candidate(s).`
        );
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to bulk update form receipt status.');
    }
  };

  // Forwarded to Unit Checkbox (CTO) - Single & Bulk
  const handleToggleUnitForwarded = async (applicantId, currentVal) => {
    try {
      const res = await selectionApi.toggleForwardedToUnit(applicantId, !currentVal);
      if (res.success) {
        showFeedback(`Battalion forwarding status updated.`);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update forwarding status.');
    }
  };

  const handleBulkToggleUnitForwarded = async (checked) => {
    if (applicants.length === 0) return;
    try {
      const res = await selectionApi.bulkToggleForwardedToUnit(
        applicants.map((a) => a._id),
        checked
      );
      if (res.success) {
        showFeedback(
          `Marked Bn Forwarded as ${checked ? 'Yes' : 'Pending'} for ${applicants.length} candidate(s).`
        );
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to bulk update forwarding status.');
    }
  };

  // Save All R1 Scores
  const handleSaveAllR1 = async () => {
    try {
      setSavingBatch(true);
      const entries = Object.entries(r1Drafts).map(([applicantId, draft]) => ({
        applicantId,
        attended: draft.attended,
        runningGrade: draft.runningGrade || '',
        activityScores: draft.activityScores,
        totalScore:
          !draft.attended || /^f$/i.test(String(draft.runningGrade || '').trim())
            ? 0
            : draft.totalScore,
      }));

      const res = await selectionApi.batchSaveScores({
        round: 'r1',
        entries,
        cycleYear: '2026-2027',
      });

      if (res.success) {
        showFeedback(`All Round 1 Physical scores saved successfully!`);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save Round 1 scores.');
    } finally {
      setSavingBatch(false);
    }
  };

  // Save All R2 Scores
  const handleSaveAllR2 = async () => {
    try {
      setSavingBatch(true);
      const entries = Object.entries(r2Drafts).map(([applicantId, draft]) => ({
        applicantId,
        attended: draft.attended,
        marks: Number(draft.marks || 0),
        maxMarks: settingsForm.r2MaxMarks || 50,
      }));

      const res = await selectionApi.batchSaveScores({
        round: 'r2',
        entries,
        cycleYear: '2026-2027',
      });

      if (res.success) {
        showFeedback(`All Round 2 Written scores saved successfully!`);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save Round 2 scores.');
    } finally {
      setSavingBatch(false);
    }
  };

  // Save All R3 Scores
  const handleSaveAllR3 = async () => {
    try {
      setSavingBatch(true);
      const entries = Object.entries(r3Drafts).map(([applicantId, draft]) => ({
        applicantId,
        attended: draft.attended,
        marks: Number(draft.marks || 0),
        maxMarks: settingsForm.r3MaxMarks || 50,
      }));

      const res = await selectionApi.batchSaveScores({
        round: 'r3',
        entries,
        cycleYear: '2026-2027',
      });

      if (res.success) {
        showFeedback(`All Round 3 Interview scores saved successfully!`);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save Round 3 scores.');
    } finally {
      setSavingBatch(false);
    }
  };

  // Settings Save
  const handleSaveSettings = async (e) => {
    if (e) e.preventDefault();
    try {
      setSavingSettings(true);
      const res = await selectionApi.updateSettings({
        totalVacancy: settingsForm.totalVacancy,
        cadetBatch: settingsForm.cadetBatch,
        isRegistrationOpen: settingsForm.isRegistrationOpen,
        nationalPortalUrl: settingsForm.nationalPortalUrl,
        r1RunningStatuses: settingsForm.r1RunningStatuses,
        r1Activities: settingsForm.r1Activities,
        r2MaxMarks: settingsForm.r2MaxMarks,
        r3MaxMarks: settingsForm.r3MaxMarks,
      });
      if (res.success) {
        showFeedback('Enrollment settings updated successfully.');
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  // PDF Form Upload (Max 10MB)
  const handleUploadPdf = async (e) => {
    e.preventDefault();
    if (!pdfFile) {
      setError('Please select an offline enrollment PDF to upload.');
      return;
    }
    if (pdfFile.size > 10 * 1024 * 1024) {
      setError('PDF exceeds maximum allowed size of 10MB.');
      return;
    }

    try {
      setUploadingPdf(true);
      const formData = new FormData();
      formData.append('formPdf', pdfFile);
      formData.append('cycleYear', '2026-2027');

      const res = await selectionApi.uploadEnrollmentFormPdf(formData);
      if (res.success) {
        showFeedback('Offline Enrollment Form PDF published successfully!');
        setPdfFile(null);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload PDF.');
    } finally {
      setUploadingPdf(false);
    }
  };

  // Dynamic Physical Activity Row Add / Edit
  const handleAddActivity = () => {
    const nextNum = settingsForm.r1Activities.length + 1;
    const newAct = {
      id: `act_${Date.now()}`,
      name: `Physical Activity ${nextNum}`,
      maxScore: 25,
    };
    setSettingsForm({
      ...settingsForm,
      r1Activities: [...settingsForm.r1Activities, newAct],
    });
  };

  const handleUpdateActivity = (index, field, value) => {
    const updated = [...settingsForm.r1Activities];
    updated[index][field] = field === 'maxScore' ? Number(value) || 0 : value;
    setSettingsForm({ ...settingsForm, r1Activities: updated });
  };

  const handleRemoveActivity = (index) => {
    if (settingsForm.r1Activities.length <= 1) {
      setError('At least one physical activity must be configured.');
      return;
    }
    const updated = settingsForm.r1Activities.filter((_, i) => i !== index);
    setSettingsForm({ ...settingsForm, r1Activities: updated });
  };

  // Print Simple Clean Notice Board PDF Sheet
  const handlePrintNoticeBoard = () => {
    window.print();
  };

  const rawOverviewActivities =
    overview?.settings?.r1Activities && overview.settings.r1Activities.length > 0
      ? overview.settings.r1Activities.filter(
          (a) => a.id !== 'act_1' && !/^(1\.6\s*km\s*)?run(ning)?$/i.test(a.name?.trim() || '')
        )
      : [];

  const configuredActivities =
    rawOverviewActivities.length > 0 ? rawOverviewActivities : settingsForm.r1Activities;

  const handleAddRunningStatus = () => {
    const val = newRunningStatus.trim();
    if (!val) return;
    if (settingsForm.r1RunningStatuses.some((s) => s.toLowerCase() === val.toLowerCase())) {
      setError(`Running status "${val}" already exists.`);
      return;
    }
    setSettingsForm({
      ...settingsForm,
      r1RunningStatuses: [...settingsForm.r1RunningStatuses, val],
    });
    setNewRunningStatus('');
  };

  const handleSaveRunningStatusEdit = (idx) => {
    const val = editingStatusVal.trim();
    if (!val) {
      setEditingStatusIdx(null);
      return;
    }
    if (
      settingsForm.r1RunningStatuses.some(
        (s, i) => i !== idx && s.toLowerCase() === val.toLowerCase()
      )
    ) {
      setError(`Running status "${val}" already exists.`);
      return;
    }
    const next = [...settingsForm.r1RunningStatuses];
    next[idx] = val;
    setSettingsForm({ ...settingsForm, r1RunningStatuses: next });
    setEditingStatusIdx(null);
    setEditingStatusVal('');
  };

  const handleDismissRunningStatus = (idx) => {
    if (settingsForm.r1RunningStatuses.length <= 1) {
      setError('At least one Running status must remain configured.');
      return;
    }
    if (editingStatusIdx === idx) setEditingStatusIdx(null);
    setSettingsForm({
      ...settingsForm,
      r1RunningStatuses: settingsForm.r1RunningStatuses.filter((_, i) => i !== idx),
    });
  };

  const configuredRunningStatuses =
    overview?.settings?.r1RunningStatuses && overview.settings.r1RunningStatuses.length > 0
      ? overview.settings.r1RunningStatuses
      : settingsForm.r1RunningStatuses;

  const isFailRunningStatus = (grade) => /^f$/i.test(String(grade || '').trim());

  const r1ConfiguredSum = settingsForm.r1Activities.reduce(
    (sum, act) => sum + Number(act.maxScore || 0),
    0
  );
  const allFormsReceived =
    applicants.length > 0 && applicants.every((a) => Boolean(a.physicalFormSubmittedToSUO));
  const allBnForwarded =
    applicants.length > 0 && applicants.every((a) => Boolean(a.physicalFormForwardedToUnit));

  const r2Max = overview?.settings?.r2MaxMarks || settingsForm.r2MaxMarks || 50;
  const r3Max = overview?.settings?.r3MaxMarks || settingsForm.r3MaxMarks || 50;

  return (
    <div className="selection-admin-workspace">
      {/* Printable Sheet for Notice Board (Visible only during window.print) */}
      <div className="notice-board-printable-doc">
        <div className="print-doc-header">
          <h2>3 ASSAM BATTALION NCC • ASSAM UNIVERSITY SILCHAR</h2>
          <h3>CADET ENROLLMENT MERIT LIST — CYCLE 2026–2027</h3>
          <p className="print-doc-meta">
            Official selection results for 1st-Year Cadet Intake • Generated on {formatDateIST(new Date())}
          </p>
        </div>

        <table className="print-doc-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Chest No</th>
              <th>Candidate Name</th>
              <th>Wing</th>
              <th>Department</th>
              <th>R1 (Physical)</th>
              <th>R2 (Written)</th>
              <th>R3 (Interview)</th>
              <th>Total Score</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {applicants.map((app) => (
              <tr key={app._id}>
                <td>#{app.calculatedRank}</td>
                <td><strong>{app.chestNo || '—'}</strong></td>
                <td>{app.name}</td>
                <td>{app.wing || '—'}</td>
                <td>{app.department}</td>
                <td>{app.r1Physical?.totalScore ?? 0}</td>
                <td>{app.r2Written?.marks ?? 0}</td>
                <td>{app.r3Interview?.marks ?? 0}</td>
                <td><strong>{app.totalMeritScore ?? 0}</strong></td>
                <td style={{ textTransform: 'uppercase', fontWeight: 'bold' }}>
                  {app.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="print-doc-signatures">
          <div className="sig-block">
            <div className="sig-line">________________________________</div>
            <span>Senior Under Officer (SUO)</span>
            <span>AUS-NCC Cadets Board</span>
          </div>
          <div className="sig-block">
            <div className="sig-line">________________________________</div>
            <span>Care Taker Officer (CTO)</span>
            <span>3 Assam Bn NCC, Assam University</span>
          </div>
        </div>
      </div>

      {/* ── Top Section: 60:40 Split Grid ────────────────────────── */}
      <div className="selection-top-grid no-print">
        {/* Card 1 (60%): Selection Demography Card */}
        <div className="card selection-demography-card">
          <div className="demography-header">
            <div>
              <h1 className="demography-title">
                {mainTab === 'intake' ? 'New Enrollment Intake' : 'Rank Selection'}
              </h1>
              <p className="demography-subtext">
                {mainTab === 'intake'
                  ? '1st-Year Cadet Induction, multi-round physical and written assessments, composite merit ranking, and Central Directory commissioning.'
                  : '2nd-Year NCO Promotion Board (CPL & LCPL), annual camp tenure evaluations, firing and drill tests, and promotion board muster.'}
              </p>
            </div>
          </div>
          {mainTab === 'rank' ? (
            <div className="demography-rank-quota-strip">
              <div className="rank-quota-chips">
                <span className="batch-stat-pill">
                  Batch: <strong>2026–2027</strong>
                </span>
                <span className="quota-chip">
                  SD / SW: <strong>1 CPL, 2 LCPL</strong>
                </span>
                <span className="quota-chip highlight-total">
                  Total Rank: <strong>06</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={handleSyncRankCadets}
                disabled={syncingRank}
                className="btn-sync-cadet-record"
                title="Synchronize 2nd-year cadets from Central Directory"
              >
                {syncingRank ? 'Syncing...' : 'Sync Cadet Record'}
              </button>
            </div>
          ) : (
            <div className="demography-stats-row">
              <span className="batch-stat-pill">
                Batch: <strong>2026–2027</strong>
              </span>
              <span className="batch-stat-pill">
                Total Vacancies: <strong>{overview?.totalVacancy ?? settingsForm.totalVacancy ?? 50}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Card 2 (40%): Sub-Service Switcher Card */}
        <div className="card selection-subservice-card">
          <div className="subservice-header">
            <span className="subservice-label">Process Selector:</span>
          </div>
          <div className="subservice-buttons-stack">
            <button
              type="button"
              className={`btn-subservice ${mainTab === 'intake' ? 'active' : ''}`}
              onClick={() => handleWorkflowChange('intake')}
            >
              <span className="subservice-title">New Enrollment Intake</span>
            </button>
            <button
              type="button"
              className={`btn-subservice ${mainTab === 'rank' ? 'active' : ''}`}
              onClick={() => handleWorkflowChange('rank')}
            >
              <span className="subservice-title">Rank Selection</span>
            </button>
          </div>
        </div>
      </div>

      {mainTab === 'rank' ? (
        <RankSelectionTab unit="3AB" cycleYear="2026-2027" refreshTrigger={rankRefreshKey} />
      ) : (
        <>
          {actionMessage && <div className="admin-alert success no-print">{actionMessage}</div>}
          {error && <div className="admin-alert error no-print">{error}</div>}

      {/* Overview Stat Cards */}
      <div className="stats-metric-grid no-print">
        <div className="metric-card">
          <span className="metric-title">Total Vacancies</span>
          <div className="metric-value">
            {overview?.statusCounts?.selected ?? 0}
            <span className="metric-limit"> / {overview?.totalVacancy ?? settingsForm.totalVacancy ?? 50}</span>
          </div>
          <span className="metric-sub">
            Registered Candidates: {overview?.totalRegistered ?? 0}
          </span>
        </div>

        <div className="metric-card">
          <span className="metric-title">Candidate Pipeline</span>
          <div className="metric-value">
            {overview?.totalOnboarded ?? 0}
            <span className="metric-limit"> onboarded</span>
          </div>
          <span className="metric-sub">
            Waiting List: {overview?.statusCounts?.waitingList ?? 0} | Forms Verified: {overview?.statusCounts?.physicalFormsReceived ?? 0}
          </span>
        </div>

        <div className="metric-card highlight-metric">
          <span className="metric-title">Enrolled in Central Directory</span>
          <div className="metric-value gold">
            {overview?.statusCounts?.enrolled ?? 0}
            <span className="metric-limit"> Cadets</span>
          </div>
          <span className="metric-sub">
            Dossiers Forwarded: {overview?.statusCounts?.dossiersForwarded ?? 0}
          </span>
        </div>
      </div>

      {/* Tabs Navigation (Clean concise tabs) */}
      <div className="selection-tabs-nav no-print">
        <button
          className={`tab-btn ${activeTab === 'master' ? 'active' : ''}`}
          onClick={() => setActiveTab('master')}
        >
          Master Merit Table
        </button>
        <button
          className={`tab-btn ${activeTab === 'r1' ? 'active' : ''}`}
          onClick={() => setActiveTab('r1')}
        >
          Physical Test
        </button>
        <button
          className={`tab-btn ${activeTab === 'r2' ? 'active' : ''}`}
          onClick={() => setActiveTab('r2')}
        >
          Written Test
        </button>
        <button
          className={`tab-btn ${activeTab === 'r3' ? 'active' : ''}`}
          onClick={() => setActiveTab('r3')}
        >
          Interview
        </button>
        <button
          className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          Settings
        </button>
      </div>

      {/* TAB 1: CTO MASTER MERIT & SELECTION TABLE */}
      {activeTab === 'master' && (
        <div className="tab-pane-card no-print">
          <div className="scoring-toolbar-header">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--navy, #002147)' }}>
                CTO Master Merit &amp; Selection Table
              </h3>
            </div>

            {/* Top-Right Document Export Buttons strictly on the Right Side of Table */}
            <div className="table-quick-export-group">
              <button
                onClick={handlePrintNoticeBoard}
                className="btn-quick-export btn-pdf"
                type="button"
                title="Print Notice Board Sheet (PDF)"
              >
                PDF
              </button>
              <a
                href={selectionApi.getExportCsvUrl('3AB', '2026-2027', wingFilter, statusFilter)}
                className="btn-quick-export btn-csv"
                target="_blank"
                rel="noopener noreferrer"
                title="Export Master Merit CSV"
              >
                CSV
              </a>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '10px 14px',
              marginBottom: '12px',
              fontSize: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>Notify by Email (BCC):</span>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={notifyStatuses.selected}
                  onChange={(e) => setNotifyStatuses((prev) => ({ ...prev, selected: e.target.checked }))}
                />
                <span>Selected ({applicants.filter((a) => a.status === 'selected').length})</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={notifyStatuses.waiting_list}
                  onChange={(e) => setNotifyStatuses((prev) => ({ ...prev, waiting_list: e.target.checked }))}
                />
                <span>Waiting List ({applicants.filter((a) => a.status === 'waiting_list').length})</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={notifyStatuses.disqualified}
                  onChange={(e) => setNotifyStatuses((prev) => ({ ...prev, disqualified: e.target.checked }))}
                />
                <span>Not Selected ({applicants.filter((a) => a.status === 'disqualified').length})</span>
              </label>
            </div>
            <button
              type="button"
              onClick={handleSendStatusEmails}
              disabled={sendingStatusMails || (!notifyStatuses.selected && !notifyStatuses.waiting_list && !notifyStatuses.disqualified)}
              className="btn-quick-export"
              style={{
                background: '#1a237e',
                color: '#fff',
                borderColor: '#1a237e',
                cursor: sendingStatusMails ? 'wait' : 'pointer',
              }}
            >
              {sendingStatusMails ? 'Sending…' : 'Send Result Emails'}
            </button>
          </div>

          <div className="table-controls-bar">
            <div className="filters-group">
              <label>Wing:</label>
              <select value={wingFilter} onChange={(e) => setWingFilter(e.target.value)}>
                <option value="ALL">All Wings (SD + SW)</option>
                <option value="SD">Senior Division (SD - Male)</option>
                <option value="SW">Senior Wing (SW - Female)</option>
              </select>

              <label>Status:</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="ALL">All Statuses</option>
                <option value="onboarded">Onboarded / In Evaluation</option>
                <option value="selected">Selected</option>
                <option value="waiting_list">Waiting List</option>
                <option value="disqualified">Disqualified</option>
                <option value="enrolled">Enrolled in Central Directory</option>
              </select>
            </div>

            <div className="search-group">
              <input
                type="text"
                placeholder="Search Chest No, Name, Roll No..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrapper">
            <table className="master-merit-table">
              <thead>
                <tr>
                  <th>Chest No</th>
                  <th>Candidate Details</th>
                  <th>R1 (Phys)</th>
                  <th>R2 (Writ)</th>
                  <th>R3 (Int)</th>
                  <th>Total Score</th>
                  <th>CTO Decision</th>
                  <th className="checkbox-col-head">
                    <label className="th-check-label" title="Mark/unmark Form Received for all visible candidates">
                      <input
                        type="checkbox"
                        checked={allFormsReceived}
                        disabled={applicants.length === 0}
                        onChange={(e) => handleBulkTogglePhysicalForm(e.target.checked)}
                      />
                      <span>Form Received</span>
                    </label>
                  </th>
                  <th className="checkbox-col-head">
                    <label className="th-check-label" title="Mark/unmark Bn Forwarded for all visible candidates">
                      <input
                        type="checkbox"
                        checked={allBnForwarded}
                        disabled={applicants.length === 0}
                        onChange={(e) => handleBulkToggleUnitForwarded(e.target.checked)}
                      />
                      <span>Bn Forwarded</span>
                    </label>
                  </th>
                  <th>Regimental No</th>
                </tr>
              </thead>
              <tbody>
                {applicants.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="empty-table-cell">
                      {loading ? 'Loading candidates...' : 'No candidates match the selected filters.'}
                    </td>
                  </tr>
                ) : (
                  applicants
                    .slice(
                      (Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) - 1) * SELECTION_PAGE_SIZE,
                      Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) * SELECTION_PAGE_SIZE
                    )
                    .map((app) => (
                    <tr key={app._id} className={`status-row ${app.status}`}>
                      <td className="chest-cell">
                        <span className="chest-tag">{app.chestNo || '—'}</span>
                      </td>
                      <td className="name-cell">
                        <div className="cand-name">{app.name}</div>
                        <div className="cand-sub">
                          {app.admissionNo} • {app.department}
                        </div>
                      </td>
                      <td className="score-cell">{app.r1Physical?.totalScore ?? 0}</td>
                      <td className="score-cell">{app.r2Written?.marks ?? 0}</td>
                      <td className="score-cell">{app.r3Interview?.marks ?? 0}</td>
                      <td className="score-cell total-cell">
                        <strong>{app.totalMeritScore ?? 0}</strong>
                      </td>
                      <td>
                        <select
                          className={`status-select ${app.status}`}
                          value={app.status}
                          onChange={(e) => handleStatusChange(app._id, e.target.value)}
                        >
                          <option value="onboarded">Onboarded</option>
                          <option value="selected">Selected</option>
                          <option value="waiting_list">Waiting List</option>
                          <option value="disqualified">Disqualified</option>
                          <option value="enrolled">Enrolled</option>
                        </select>
                      </td>
                      <td className="checkbox-cell checkbox-center-cell">
                        <input
                          type="checkbox"
                          className="table-row-checkbox"
                          aria-label={`Form Received for ${app.name}`}
                          checked={Boolean(app.physicalFormSubmittedToSUO)}
                          onChange={() =>
                            handleTogglePhysicalForm(app._id, app.physicalFormSubmittedToSUO)
                          }
                        />
                      </td>
                      <td className="checkbox-cell checkbox-center-cell">
                        <input
                          type="checkbox"
                          className="table-row-checkbox"
                          aria-label={`Bn Forwarded for ${app.name}`}
                          checked={Boolean(app.physicalFormForwardedToUnit)}
                          onChange={() =>
                            handleToggleUnitForwarded(app._id, app.physicalFormForwardedToUnit)
                          }
                        />
                      </td>
                      <td className="reg-no-cell">
                        {app.regimentalNo ? (
                          <span className="reg-tag">{app.regimentalNo}</span>
                        ) : (
                          <span className="reg-empty">Awaiting</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE)))}
            totalItems={applicants.length}
            pageSize={SELECTION_PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemLabel="candidates"
          />
        </div>
      )}

      {/* TAB 2: PHYSICAL TEST SCORING SHEET */}
      {activeTab === 'r1' && (
        <div className="tab-pane-card no-print">
          <div className="scoring-toolbar-header">
            <div>
              <h3>Physical Test Score Sheet</h3>
            </div>
            <button
              className="btn-batch-save-primary"
              onClick={handleSaveAllR1}
              disabled={savingBatch}
            >
              {savingBatch ? 'Saving...' : 'Save as Draft'}
            </button>
          </div>

          <div className="table-wrapper">
            <table className="scoring-table">
              <thead>
                <tr>
                  <th>Chest No</th>
                  <th>Candidate Name</th>
                  <th>Attendance</th>
                  <th>Running</th>
                  {configuredActivities.map((act) => (
                    <th key={act.id}>
                      {act.name} <span className="th-max">({act.maxScore} pts)</span>
                    </th>
                  ))}
                  <th>Total Physical Pts</th>
                </tr>
              </thead>
              <tbody>
                {applicants
                  .slice(
                    (Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) - 1) * SELECTION_PAGE_SIZE,
                    Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) * SELECTION_PAGE_SIZE
                  )
                  .map((app) => {
                  const draft = r1Drafts[app._id] || {
                    attended: false,
                    runningGrade: '',
                    activityScores: {},
                    totalScore: 0,
                  };
                  const isPresent = Boolean(draft.attended);
                  const currentGrade = isPresent ? draft.runningGrade || '' : '';
                  const isRunningFail = isFailRunningStatus(currentGrade);
                  const isArchivedGrade =
                    currentGrade &&
                    !configuredRunningStatuses.some(
                      (s) => s.toLowerCase() === currentGrade.toLowerCase()
                    );

                  return (
                    <tr key={app._id} className={!isPresent ? 'absent-row' : ''}>
                      <td>
                        <strong>{app.chestNo || '—'}</strong>
                      </td>
                      <td>{app.name}</td>
                      <td>
                        <label className="attendance-toggle-label">
                          <input
                            type="checkbox"
                            checked={isPresent}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              const calcSum = Object.values(draft.activityScores || {}).reduce(
                                (acc, v) => acc + Number(v || 0),
                                0
                              );
                              const updatedDraft = {
                                ...draft,
                                attended: checked,
                                totalScore:
                                  checked && !isFailRunningStatus(draft.runningGrade) ? calcSum : 0,
                              };
                              setR1Drafts({
                                ...r1Drafts,
                                [app._id]: updatedDraft,
                              });
                            }}
                          />
                          <span className={`att-badge ${isPresent ? 'present' : 'absent'}`}>
                            {isPresent ? 'Present' : 'Absent'}
                          </span>
                        </label>
                      </td>

                      {/* Configurable Running Status Grade */}
                      <td>
                        <select
                          className={`running-grade-select ${isRunningFail ? 'grade-fail' : ''}`}
                          disabled={!isPresent}
                          value={currentGrade}
                          onChange={(e) => {
                            const grade = e.target.value;
                            const calcSum = Object.values(draft.activityScores || {}).reduce(
                              (acc, v) => acc + Number(v || 0),
                              0
                            );
                            setR1Drafts({
                              ...r1Drafts,
                              [app._id]: {
                                ...draft,
                                runningGrade: grade,
                                totalScore: isPresent && !isFailRunningStatus(grade) ? calcSum : 0,
                              },
                            });
                          }}
                        >
                          <option value="">—</option>
                          {configuredRunningStatuses.map((statusLabel) => (
                            <option key={statusLabel} value={statusLabel}>
                              {statusLabel}
                            </option>
                          ))}
                          {isArchivedGrade && (
                            <option value={currentGrade}>{currentGrade} (Archived)</option>
                          )}
                        </select>
                      </td>

                      {/* Dynamic Numerical Activity Columns */}
                      {configuredActivities.map((act) => {
                        const actVal = draft.activityScores?.[act.id] ?? 0;
                        return (
                          <td key={act.id}>
                            <input
                              type="number"
                              min="0"
                              max={act.maxScore}
                              disabled={!isPresent || isRunningFail}
                              className="input-score-num"
                              value={isPresent && !isRunningFail ? actVal : 0}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                const newScores = {
                                  ...(draft.activityScores || {}),
                                  [act.id]: val,
                                };
                                const newTotal = Object.values(newScores).reduce(
                                  (acc, v) => acc + Number(v || 0),
                                  0
                                );
                                setR1Drafts({
                                  ...r1Drafts,
                                  [app._id]: {
                                    ...draft,
                                    activityScores: newScores,
                                    totalScore: isRunningFail ? 0 : newTotal,
                                  },
                                });
                              }}
                            />
                          </td>
                        );
                      })}

                      <td>
                        <strong
                          style={{
                            color: isRunningFail ? '#c62828' : '#001f3f',
                            fontSize: '1.05rem',
                          }}
                        >
                          {isPresent && !isRunningFail ? draft.totalScore ?? 0 : 0}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE)))}
            totalItems={applicants.length}
            pageSize={SELECTION_PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemLabel="candidates"
          />
        </div>
      )}

      {/* TAB 3: WRITTEN TEST ASSESSMENT */}
      {activeTab === 'r2' && (
        <div className="tab-pane-card no-print">
          <div className="scoring-toolbar-header">
            <div>
              <h3>Written Test Paper Score Entry</h3>
              <p>
                Record raw paper marks. Max score configured: <strong>{r2Max} marks</strong>.
              </p>
            </div>
            <button
              className="btn-batch-save-primary"
              onClick={handleSaveAllR2}
              disabled={savingBatch}
            >
              {savingBatch ? 'Saving...' : 'Save as Draft'}
            </button>
          </div>

          <div className="table-wrapper">
            <table className="scoring-table">
              <thead>
                <tr>
                  <th>Chest No</th>
                  <th>Candidate Name</th>
                  <th>Department</th>
                  <th>Attendance</th>
                  <th>Paper Marks (out of {r2Max})</th>
                </tr>
              </thead>
              <tbody>
                {applicants
                  .slice(
                    (Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) - 1) * SELECTION_PAGE_SIZE,
                    Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) * SELECTION_PAGE_SIZE
                  )
                  .map((app) => {
                  const draft = r2Drafts[app._id] || { attended: false, marks: 0 };
                  const isPresent = Boolean(draft.attended);

                  return (
                    <tr key={app._id} className={!isPresent ? 'absent-row' : ''}>
                      <td>
                        <strong>{app.chestNo || '—'}</strong>
                      </td>
                      <td>{app.name}</td>
                      <td>{app.department}</td>
                      <td>
                        <label className="attendance-toggle-label">
                          <input
                            type="checkbox"
                            checked={isPresent}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setR2Drafts({
                                ...r2Drafts,
                                [app._id]: {
                                  ...draft,
                                  attended: checked,
                                  marks: checked ? draft.marks : 0,
                                },
                              });
                            }}
                          />
                          <span className={`att-badge ${isPresent ? 'present' : 'absent'}`}>
                            {isPresent ? 'Present' : 'Absent'}
                          </span>
                        </label>
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input-score-num"
                          min="0"
                          max={r2Max}
                          disabled={!isPresent}
                          value={isPresent ? draft.marks ?? 0 : 0}
                          onChange={(e) =>
                            setR2Drafts({
                              ...r2Drafts,
                              [app._id]: { ...draft, marks: Number(e.target.value) },
                            })
                          }
                        />
                        <span className="unit-label">/ {r2Max}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE)))}
            totalItems={applicants.length}
            pageSize={SELECTION_PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemLabel="candidates"
          />
        </div>
      )}

      {/* TAB 4: INTERVIEW SCORING */}
      {activeTab === 'r3' && (
        <div className="tab-pane-card no-print">
          <div className="scoring-toolbar-header">
            <div>
              <h3>Interview Score Entry</h3>
              <p>
                Record interview marks evaluated by CTO sir &amp; interview board. Max score configured: <strong>{r3Max} marks</strong>.
              </p>
            </div>
            <button
              className="btn-batch-save-primary"
              onClick={handleSaveAllR3}
              disabled={savingBatch}
            >
              {savingBatch ? 'Saving...' : 'Save as Draft'}
            </button>
          </div>

          <div className="table-wrapper">
            <table className="scoring-table">
              <thead>
                <tr>
                  <th>Chest No</th>
                  <th>Candidate Name</th>
                  <th>Department</th>
                  <th>Attendance</th>
                  <th>Interview Marks (out of {r3Max})</th>
                </tr>
              </thead>
              <tbody>
                {applicants
                  .slice(
                    (Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) - 1) * SELECTION_PAGE_SIZE,
                    Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE))) * SELECTION_PAGE_SIZE
                  )
                  .map((app) => {
                  const draft = r3Drafts[app._id] || { attended: false, marks: 0 };
                  const isPresent = Boolean(draft.attended);

                  return (
                    <tr key={app._id} className={!isPresent ? 'absent-row' : ''}>
                      <td>
                        <strong>{app.chestNo || '—'}</strong>
                      </td>
                      <td>{app.name}</td>
                      <td>{app.department}</td>
                      <td>
                        <label className="attendance-toggle-label">
                          <input
                            type="checkbox"
                            checked={isPresent}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setR3Drafts({
                                ...r3Drafts,
                                [app._id]: {
                                  ...draft,
                                  attended: checked,
                                  marks: checked ? draft.marks : 0,
                                },
                              });
                            }}
                          />
                          <span className={`att-badge ${isPresent ? 'present' : 'absent'}`}>
                            {isPresent ? 'Present' : 'Absent'}
                          </span>
                        </label>
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input-score-num"
                          min="0"
                          max={r3Max}
                          disabled={!isPresent}
                          value={isPresent ? draft.marks ?? 0 : 0}
                          onChange={(e) =>
                            setR3Drafts({
                              ...r3Drafts,
                              [app._id]: { ...draft, marks: Number(e.target.value) },
                            })
                          }
                        />
                        <span className="unit-label">/ {r3Max}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={Math.min(currentPage, Math.max(1, Math.ceil(applicants.length / SELECTION_PAGE_SIZE)))}
            totalItems={applicants.length}
            pageSize={SELECTION_PAGE_SIZE}
            onPageChange={setCurrentPage}
            itemLabel="candidates"
          />
        </div>
      )}

      {/* TAB 5: SETTINGS (2-Column Layout) */}
      {activeTab === 'settings' && (
        <div className="settings-tab-layout no-print">
          {/* Left Card (~65%): Intake & Scoring */}
          <div className="tab-pane-card settings-col">
            <div className="settings-card-head">
              <h3>Intake &amp; Scoring</h3>
              <p className="sub-p">Batch, sanctioned vacancy, and marks for Rounds 1–3.</p>
            </div>

            <form onSubmit={handleSaveSettings} className="settings-form">
              <div className="settings-row">
                <div className="form-group">
                  <label>Batch</label>
                  <input
                    type="text"
                    placeholder="e.g. 2026-2029"
                    value={settingsForm.cadetBatch}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, cadetBatch: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Total Vacancy</label>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.totalVacancy}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, totalVacancy: Number(e.target.value) })
                    }
                    required
                  />
                </div>
              </div>

              <hr className="settings-divider" />

              {/* Round 1: Physical Test (Clean split: 1A Grade Only vs 1B Scored Exercises) */}
              <div className="round-section">
                <div className="round-section-intro">
                  <span className="round-section-title">Round 1: Physical Test</span>
                  <p className="sub-p" style={{ margin: '2px 0 0' }}>
                    Running is graded Pass/Fail separately; other exercises add up to 20 pts.
                  </p>
                </div>

                {/* 1A: Fixed Running (Grade Only — NO points badge) */}
                <div className="r1-subsection-card">
                  <div className="running-config-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="r1-subsection-title">1A. Running</span>
                      <span className="r1-fixed-pill">Fixed • Grade Only</span>
                    </div>
                    <span className="running-help-text">
                      Not counted in 20 pts (F = Fail)
                    </span>
                  </div>
                  <div className="running-status-chips">
                    {settingsForm.r1RunningStatuses.map((statusLabel, idx) => (
                      <div key={`${statusLabel}-${idx}`} className="running-status-chip">
                        {editingStatusIdx === idx ? (
                          <>
                            <input
                              type="text"
                              className="running-chip-edit-input"
                              value={editingStatusVal}
                              maxLength={16}
                              autoFocus
                              onChange={(e) => setEditingStatusVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveRunningStatusEdit(idx);
                                } else if (e.key === 'Escape') {
                                  setEditingStatusIdx(null);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="chip-icon-btn save"
                              onClick={() => handleSaveRunningStatusEdit(idx)}
                              title="Save grade"
                            >
                              ✓
                            </button>
                          </>
                        ) : (
                          <>
                            <span
                              className={`chip-text ${isFailRunningStatus(statusLabel) ? 'fail-text' : ''}`}
                            >
                              {statusLabel}{isFailRunningStatus(statusLabel) ? ' (Fail)' : ''}
                            </span>
                            <button
                              type="button"
                              className="chip-icon-btn edit"
                              onClick={() => {
                                setEditingStatusIdx(idx);
                                setEditingStatusVal(statusLabel);
                              }}
                              title="Edit grade"
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              className="chip-icon-btn dismiss"
                              onClick={() => handleDismissRunningStatus(idx)}
                              title="Remove grade"
                            >
                              ✕
                            </button>
                          </>
                        )}
                      </div>
                    ))}

                    <div className="running-status-add">
                      <input
                        type="text"
                        placeholder="Add grade (e.g. VG)"
                        value={newRunningStatus}
                        maxLength={16}
                        onChange={(e) => setNewRunningStatus(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddRunningStatus();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleAddRunningStatus}
                        className="btn-chip-add"
                      >
                        + Add Grade
                      </button>
                    </div>
                  </div>
                </div>

                {/* 1B: Other Scored Exercises (Clear Total: X / 20 pts badge) */}
                <div className="r1-subsection-card">
                  <div className="dyn-box-header" style={{ marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="r1-subsection-title">1B. Scored Exercises</span>
                      <span className={`round-pts-pill ${r1ConfiguredSum === 20 ? 'ok' : 'warn'}`}>
                        Total: {r1ConfiguredSum} / 20 pts{r1ConfiguredSum === 20 ? '' : ' (adjust to 20)'}
                      </span>
                    </div>
                    <button type="button" onClick={handleAddActivity} className="btn-add-act">
                      + Add Exercise
                    </button>
                  </div>

                  {settingsForm.r1Activities.map((act, idx) => (
                    <div key={act.id || idx} className="dyn-act-row">
                      <input
                        type="text"
                        placeholder="e.g. Push-ups / Sit-ups"
                        value={act.name}
                        onChange={(e) => handleUpdateActivity(idx, 'name', e.target.value)}
                        required
                      />
                      <div className="dyn-act-pts">
                        <input
                          type="number"
                          min="1"
                          placeholder="Pts"
                          value={act.maxScore}
                          onChange={(e) => handleUpdateActivity(idx, 'maxScore', e.target.value)}
                          required
                        />
                        <span>pts</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveActivity(idx)}
                        className="btn-del-act"
                        title="Remove exercise"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <hr className="settings-divider" />

              {/* Round 2 & Round 3 */}
              <div className="settings-row">
                <div className="form-group">
                  <label>Round 2: Written Max Marks</label>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.r2MaxMarks}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, r2MaxMarks: Number(e.target.value) })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Round 3: Interview Max Marks</label>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.r3MaxMarks}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, r3MaxMarks: Number(e.target.value) })
                    }
                    required
                  />
                </div>
              </div>

              <div className="settings-submit-end">
                <button type="submit" className="btn-save-settings" disabled={savingSettings}>
                  {savingSettings ? 'Saving…' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column (~35%): Compact Stacked Portal Registration + Offline Enrollment Form Cards */}
          <div className="settings-right-stack">
            <div className="tab-pane-card settings-col">
              <div className="settings-card-head">
                <h3>Portal Registration</h3>
                <p className="sub-p">Public intake status and DG NCC link.</p>
              </div>

              <form onSubmit={handleSaveSettings} className="settings-form">
                <div className="form-group">
                  <label>Registration Status</label>
                  <label className="reg-status-toggle-row">
                    <input
                      type="checkbox"
                      checked={settingsForm.isRegistrationOpen}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, isRegistrationOpen: e.target.checked })
                      }
                    />
                    <span className="reg-status-text">
                      {settingsForm.isRegistrationOpen
                        ? 'Accepting 1st-year applications'
                        : 'Registrations paused'}
                    </span>
                    <span className={`reg-status-pill ${settingsForm.isRegistrationOpen ? 'open' : 'closed'}`}>
                      {settingsForm.isRegistrationOpen ? 'Open' : 'Closed'}
                    </span>
                  </label>
                </div>

                <div className="form-group">
                  <label>DG NCC Portal URL</label>
                  <input
                    type="url"
                    value={settingsForm.nationalPortalUrl}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, nationalPortalUrl: e.target.value })
                    }
                    required
                  />
                </div>

                <button type="submit" className="btn-save-settings" style={{ width: '100%' }} disabled={savingSettings}>
                  {savingSettings ? 'Saving…' : 'Save Portal Settings'}
                </button>
              </form>
            </div>

            <div className="tab-pane-card settings-col">
              <div className="settings-card-head">
                <h3>Offline Enrollment Form</h3>
                <p className="sub-p">PDF downloaded by selected candidates.</p>
              </div>

              <div className="current-pdf-box">
                {overview?.settings?.enrollmentFormUrl ? (
                  <div className="pdf-link-container">
                    <a
                      href={overview.settings.enrollmentFormUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pdf-preview-link"
                    >
                      {overview.settings.enrollmentFormName || 'NCC_Enrollment_Form.pdf'} →
                    </a>
                    <span className="pdf-status-tag">Published</span>
                  </div>
                ) : (
                  <div className="no-pdf-tag">No PDF form published yet. Upload below.</div>
                )}
              </div>

              <form onSubmit={handleUploadPdf} className="upload-pdf-form">
                <div className="form-group">
                  <label>Replace PDF</label>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) => setPdfFile(e.target.files[0])}
                    required
                  />
                  <span className="field-hint">PDF only • Max 10 MB</span>
                </div>

                <button type="submit" className="btn-upload-pdf" style={{ width: '100%' }} disabled={uploadingPdf}>
                  {uploadingPdf ? 'Uploading…' : 'Upload Form'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
