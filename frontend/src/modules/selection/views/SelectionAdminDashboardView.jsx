import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import RankSelectionTab from './RankSelectionTab';
import './SelectionAdminDashboardView.css';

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

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    sdVacancy: 35,
    swVacancy: 15,
    cadetBatch: '2026-2029',
    isRegistrationOpen: true,
    nationalPortalUrl: 'https://nccauto.gov.in/enrolment',
    guidelines: '',
    r1Activities: [
      { id: 'act_1', name: '1.6km Run', maxScore: 40 },
      { id: 'act_2', name: 'Push-ups', maxScore: 30 },
      { id: 'act_3', name: 'Chin-ups / Sit-ups', maxScore: 30 },
    ],
    r2MaxMarks: 50,
    r3MaxMarks: 50,
  });

  const [pdfFile, setPdfFile] = useState(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const [syncingRank, setSyncingRank] = useState(false);
  const [rankRefreshKey, setRankRefreshKey] = useState(0);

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

      const activeActivities =
        settingsRes.data?.r1Activities && settingsRes.data.r1Activities.length > 0
          ? settingsRes.data.r1Activities
          : [
              { id: 'act_1', name: '1.6km Run', maxScore: 40 },
              { id: 'act_2', name: 'Push-ups', maxScore: 30 },
              { id: 'act_3', name: 'Chin-ups / Sit-ups', maxScore: 30 },
            ];

      if (applicantsRes.success) {
        setApplicants(applicantsRes.data);

        // Prepopulate score drafts
        const r1 = {};
        const r2 = {};
        const r3 = {};

        applicantsRes.data.forEach((app) => {
          // Dynamic activity score dictionary
          const actScores = {};
          activeActivities.forEach((act) => {
            let sc = 0;
            if (app.r1Physical?.activityScores && app.r1Physical.activityScores[act.id] !== undefined) {
              sc = Number(app.r1Physical.activityScores[act.id]);
            } else if (act.id === 'act_1') {
              sc = Number(app.r1Physical?.runScore || 0);
            } else if (act.id === 'act_2') {
              sc = Number(app.r1Physical?.pushupsScore || 0);
            } else if (act.id === 'act_3') {
              sc = Number(app.r1Physical?.chinupsScore || app.r1Physical?.situpsScore || 0);
            }
            actScores[act.id] = sc;
          });

          const isR1Attended =
            app.r1Physical?.attended !== undefined ? Boolean(app.r1Physical.attended) : false;

          let r1Total = 0;
          if (isR1Attended) {
            r1Total = Object.values(actScores).reduce((acc, v) => acc + Number(v || 0), 0);
            if (r1Total === 0 && app.r1Physical?.totalScore > 0) {
              r1Total = app.r1Physical.totalScore;
            }
          }

          r1[app._id] = {
            attended: isR1Attended,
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
        setSettingsForm({
          sdVacancy: settingsRes.data.vacancies?.sd ?? 35,
          swVacancy: settingsRes.data.vacancies?.sw ?? 15,
          cadetBatch: settingsRes.data.cadetBatch || '2026-2029',
          isRegistrationOpen: settingsRes.data.isRegistrationOpen ?? true,
          nationalPortalUrl:
            settingsRes.data.nationalPortalUrl || 'https://nccauto.gov.in/enrolment',
          guidelines: settingsRes.data.guidelines || '',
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

  // Physical Form Checkbox (SUO)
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

  // Forwarded to Unit Checkbox (CTO)
  const handleToggleUnitForwarded = async (applicantId, currentVal) => {
    try {
      const res = await selectionApi.toggleForwardedToUnit(applicantId, !currentVal);
      if (res.success) {
        showFeedback(`Battalion dossier status updated.`);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update dossier status.');
    }
  };

  // Save All R1 Scores
  const handleSaveAllR1 = async () => {
    try {
      setSavingBatch(true);
      const entries = Object.entries(r1Drafts).map(([applicantId, draft]) => ({
        applicantId,
        attended: draft.attended,
        activityScores: draft.activityScores,
        totalScore: draft.totalScore,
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
    e.preventDefault();
    try {
      setSavingSettings(true);
      const res = await selectionApi.updateSettings({
        vacancies: { sd: settingsForm.sdVacancy, sw: settingsForm.swVacancy },
        cadetBatch: settingsForm.cadetBatch,
        isRegistrationOpen: settingsForm.isRegistrationOpen,
        nationalPortalUrl: settingsForm.nationalPortalUrl,
        guidelines: settingsForm.guidelines,
        r1Activities: settingsForm.r1Activities,
        r2MaxMarks: settingsForm.r2MaxMarks,
        r3MaxMarks: settingsForm.r3MaxMarks,
      });
      if (res.success) {
        showFeedback('Selection cycle settings and activities updated.');
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  // PDF Form Upload
  const handleUploadPdf = async (e) => {
    e.preventDefault();
    if (!pdfFile) {
      setError('Please select an offline enrollment PDF to upload.');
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

  const configuredActivities =
    overview?.settings?.r1Activities && overview.settings.r1Activities.length > 0
      ? overview.settings.r1Activities
      : settingsForm.r1Activities;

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
            Official selection results for 1st-Year Cadet Intake • Generated on {new Date().toLocaleDateString()}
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
                Total Vacancies: <strong>50</strong>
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
          <span className="metric-title">SD Vacancies (Senior Division)</span>
          <div className="metric-value">
            {overview?.wings?.sd?.selected ?? 0}
            <span className="metric-limit"> / {overview?.wings?.sd?.vacancy ?? 35}</span>
          </div>
          <span className="metric-sub">
            Total SD Candidates: {overview?.wings?.sd?.total ?? 0}
          </span>
        </div>

        <div className="metric-card">
          <span className="metric-title">SW Vacancies (Senior Wing)</span>
          <div className="metric-value">
            {overview?.wings?.sw?.selected ?? 0}
            <span className="metric-limit"> / {overview?.wings?.sw?.vacancy ?? 15}</span>
          </div>
          <span className="metric-sub">
            Total SW Candidates: {overview?.wings?.sw?.total ?? 0}
          </span>
        </div>

        <div className="metric-card">
          <span className="metric-title">Candidate Pipeline</span>
          <div className="metric-value">
            {overview?.totalOnboarded ?? 0}
            <span className="metric-limit"> onboarded</span>
          </div>
          <span className="metric-sub">
            Registered: {overview?.totalRegistered ?? 0} | WL: {overview?.statusCounts?.waitingList ?? 0}
          </span>
        </div>

        <div className="metric-card highlight-metric">
          <span className="metric-title">Enrolled in Central Directory</span>
          <div className="metric-value gold">
            {overview?.statusCounts?.enrolled ?? 0}
            <span className="metric-limit"> Cadets</span>
          </div>
          <span className="metric-sub">
            Forms Verified: {overview?.statusCounts?.physicalFormsReceived ?? 0} | Dossiers: {overview?.statusCounts?.dossiersForwarded ?? 0}
          </span>
        </div>
      </div>

      {/* Tabs Navigation (Clean text buttons, no dark blocks) */}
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
          Round 1: Physical Scoring
        </button>
        <button
          className={`tab-btn ${activeTab === 'r2' ? 'active' : ''}`}
          onClick={() => setActiveTab('r2')}
        >
          Round 2: Written Paper
        </button>
        <button
          className={`tab-btn ${activeTab === 'r3' ? 'active' : ''}`}
          onClick={() => setActiveTab('r3')}
        >
          Round 3: Interview Assessment
        </button>
        <button
          className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          Cycle Settings &amp; Offline Form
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
                  <th>Rank</th>
                  <th>Chest No</th>
                  <th>Candidate Details</th>
                  <th>Wing</th>
                  <th>R1 (Phys)</th>
                  <th>R2 (Writ)</th>
                  <th>R3 (Int)</th>
                  <th>Total Score</th>
                  <th>CTO Decision</th>
                  <th>SUO Form Received</th>
                  <th>Bn Forwarded</th>
                  <th>Regimental No</th>
                </tr>
              </thead>
              <tbody>
                {applicants.length === 0 ? (
                  <tr>
                    <td colSpan="12" className="empty-table-cell">
                      {loading ? 'Loading candidates...' : 'No candidates match the selected filters.'}
                    </td>
                  </tr>
                ) : (
                  applicants.map((app) => (
                    <tr key={app._id} className={`status-row ${app.status}`}>
                      <td className="rank-cell">
                        <strong>#{app.calculatedRank}</strong>
                      </td>
                      <td className="chest-cell">
                        <span className="chest-tag">{app.chestNo || '—'}</span>
                      </td>
                      <td className="name-cell">
                        <div className="cand-name">{app.name}</div>
                        <div className="cand-sub">
                          {app.admissionNo} • {app.department}
                        </div>
                      </td>
                      <td>
                        <span className={`wing-badge ${app.wing}`}>{app.wing || '—'}</span>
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
                      <td className="checkbox-cell">
                        <label className="custom-check-label">
                          <input
                            type="checkbox"
                            checked={Boolean(app.physicalFormSubmittedToSUO)}
                            onChange={() =>
                              handleTogglePhysicalForm(app._id, app.physicalFormSubmittedToSUO)
                            }
                          />
                          <span className="check-text">
                            {app.physicalFormSubmittedToSUO ? 'Received' : 'Pending'}
                          </span>
                        </label>
                      </td>
                      <td className="checkbox-cell">
                        <label className="custom-check-label">
                          <input
                            type="checkbox"
                            checked={Boolean(app.physicalFormForwardedToUnit)}
                            onChange={() =>
                              handleToggleUnitForwarded(app._id, app.physicalFormForwardedToUnit)
                            }
                          />
                          <span className="check-text">
                            {app.physicalFormForwardedToUnit ? 'Forwarded' : 'Pending'}
                          </span>
                        </label>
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
        </div>
      )}

      {/* TAB 2: ROUND 1 (DYNAMIC PHYSICAL SCORING SHEET) */}
      {activeTab === 'r1' && (
        <div className="tab-pane-card no-print">
          <div className="scoring-toolbar-header">
            <div>
              <h3>Round 1: Physical Evaluation Score Sheet</h3>
              <p>
                Dynamic physical activities configured for this cycle. Mark attendance and enter activity scores. Total points auto-calculate.
              </p>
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
                  <th>Wing</th>
                  <th>Attendance</th>
                  {configuredActivities.map((act) => (
                    <th key={act.id}>
                      {act.name} <span className="th-max">({act.maxScore} pts)</span>
                    </th>
                  ))}
                  <th>Total Physical Pts</th>
                </tr>
              </thead>
              <tbody>
                {applicants.map((app) => {
                  const draft = r1Drafts[app._id] || { attended: false, activityScores: {}, totalScore: 0 };
                  const isPresent = Boolean(draft.attended);

                  return (
                    <tr key={app._id} className={!isPresent ? 'absent-row' : ''}>
                      <td>
                        <strong>{app.chestNo || '—'}</strong>
                      </td>
                      <td>{app.name}</td>
                      <td>
                        <span className={`wing-badge ${app.wing}`}>{app.wing}</span>
                      </td>
                      <td>
                        <label className="attendance-toggle-label">
                          <input
                            type="checkbox"
                            checked={isPresent}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              const updatedDraft = {
                                ...draft,
                                attended: checked,
                                totalScore: checked
                                  ? Object.values(draft.activityScores || {}).reduce(
                                      (acc, v) => acc + Number(v || 0),
                                      0
                                    )
                                  : 0,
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

                      {/* Dynamic Activity Columns */}
                      {configuredActivities.map((act) => {
                        const actVal = draft.activityScores?.[act.id] ?? 0;
                        return (
                          <td key={act.id}>
                            <input
                              type="number"
                              min="0"
                              max={act.maxScore}
                              disabled={!isPresent}
                              className="input-score-num"
                              value={isPresent ? actVal : 0}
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
                                    totalScore: newTotal,
                                  },
                                });
                              }}
                            />
                          </td>
                        );
                      })}

                      <td>
                        <strong style={{ color: '#001f3f', fontSize: '1.05rem' }}>
                          {isPresent ? draft.totalScore ?? 0 : 0}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ROUND 2 (WRITTEN PAPER ASSESSMENT) */}
      {activeTab === 'r2' && (
        <div className="tab-pane-card no-print">
          <div className="scoring-toolbar-header">
            <div>
              <h3>Round 2: Written Test Paper Score Entry</h3>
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
                  <th>Wing</th>
                  <th>Attendance</th>
                  <th>Paper Marks (out of {r2Max})</th>
                </tr>
              </thead>
              <tbody>
                {applicants.map((app) => {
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
                        <span className={`wing-badge ${app.wing}`}>{app.wing}</span>
                      </td>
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
        </div>
      )}

      {/* TAB 4: ROUND 3 (INTERVIEW SCORING) */}
      {activeTab === 'r3' && (
        <div className="tab-pane-card no-print">
          <div className="scoring-toolbar-header">
            <div>
              <h3>Round 3: Officer Interview Score Entry</h3>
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
                  <th>Wing</th>
                  <th>Attendance</th>
                  <th>Interview Marks (out of {r3Max})</th>
                </tr>
              </thead>
              <tbody>
                {applicants.map((app) => {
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
                        <span className={`wing-badge ${app.wing}`}>{app.wing}</span>
                      </td>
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
        </div>
      )}

      {/* TAB 5: CYCLE SETTINGS & OFFLINE ENROLLMENT FORM */}
      {activeTab === 'settings' && (
        <div className="settings-tab-layout no-print">
          {/* Vacancies and Rules */}
          <div className="tab-pane-card settings-col">
            <h3>Cycle Vacancy &amp; Portal Configuration</h3>
            <p className="sub-p">Configure sanctioned vacancies, dynamic activities, and max marks for 3 Assam Bn NCC.</p>

            <form onSubmit={handleSaveSettings} className="settings-form">
              <div className="form-group">
                <label>New Cadet Batch (3-Year Tenure)</label>
                <input
                  type="text"
                  placeholder="e.g. 2026-2029"
                  value={settingsForm.cadetBatch}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, cadetBatch: e.target.value })
                  }
                  required
                />
                <span className="field-hint">
                  The permanent batch stamped onto newly enrolled cadets in the Central Directory upon Regimental Number activation.
                </span>
              </div>

              <div className="settings-row">
                <div className="form-group">
                  <label>Senior Division (SD - Male) Vacancies</label>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.sdVacancy}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, sdVacancy: Number(e.target.value) })
                    }
                    required
                  />
                  <span className="field-hint">Sanctioned seats for 1st Year SD cadets</span>
                </div>

                <div className="form-group">
                  <label>Senior Wing (SW - Female) Vacancies</label>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.swVacancy}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, swVacancy: Number(e.target.value) })
                    }
                    required
                  />
                  <span className="field-hint">Sanctioned seats for 1st Year SW cadets</span>
                </div>
              </div>

              {/* Dynamic Physical Activities Configuration */}
              <div className="dynamic-activities-box">
                <div className="dyn-box-header">
                  <label>Round 1: Dynamic Physical Activities</label>
                  <button type="button" onClick={handleAddActivity} className="btn-add-act">
                    + Add Activity
                  </button>
                </div>
                <span className="field-hint" style={{ marginBottom: '10px', display: 'block' }}>
                  Define the activities and maximum points for the physical test this cycle.
                </span>

                {settingsForm.r1Activities.map((act, idx) => (
                  <div key={act.id || idx} className="dyn-act-row">
                    <input
                      type="text"
                      placeholder="e.g. 1.6km Run / Shuttle Run"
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
                      title="Remove activity"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>

              <div className="settings-row">
                <div className="form-group">
                  <label>Round 2 (Written Test) Max Marks</label>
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
                  <label>Round 3 (Interview) Max Marks</label>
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

              <div className="form-group">
                <label>DG NCC National Online Portal URL</label>
                <input
                  type="url"
                  value={settingsForm.nationalPortalUrl}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, nationalPortalUrl: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>Public Registration Switch</label>
                <label className="toggle-switch-label">
                  <input
                    type="checkbox"
                    checked={settingsForm.isRegistrationOpen}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, isRegistrationOpen: e.target.checked })
                    }
                  />
                  <span>
                    {settingsForm.isRegistrationOpen
                      ? '✓ Public Registrations OPEN (Landing page & signup active)'
                      : '⛔ Registrations CLOSED (New student signups locked)'}
                  </span>
                </label>
                <span className="field-hint" style={{ marginTop: '4px' }}>
                  {settingsForm.isRegistrationOpen
                    ? 'First-year students can currently register on the portal.'
                    : 'Landing page CTA is disabled and signup form is locked with an official notice.'}
                </span>
              </div>

              <div className="form-group">
                <label>Selection Day Guidelines for Candidates</label>
                <textarea
                  rows="3"
                  value={settingsForm.guidelines}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, guidelines: e.target.value })
                  }
                  placeholder="Instructions displayed on candidate dashboards..."
                />
              </div>

              <button type="submit" className="btn-save-settings" disabled={savingSettings}>
                {savingSettings ? 'Saving Settings...' : 'Update Selection Cycle Settings'}
              </button>
            </form>
          </div>

          {/* Form PDF Upload */}
          <div className="tab-pane-card settings-col">
            <h3>Offline Enrollment Form</h3>
            <p className="sub-p">
              Upload the pre-approved PDF document that candidates download in Stage 5 for physical signatures.
            </p>

            <div className="current-pdf-box">
              <span className="pdf-label">Current Published Document:</span>
              {overview?.settings?.enrollmentFormUrl ? (
                <div className="pdf-link-container">
                  <a
                    href={overview.settings.enrollmentFormUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pdf-preview-link"
                  >
                    📄 {overview.settings.enrollmentFormName || 'Download Current Offline Form'} ↗
                  </a>
                  <span className="pdf-status-tag">Published</span>
                </div>
              ) : (
                <div className="no-pdf-tag">No offline enrollment form currently published. Upload below.</div>
              )}
            </div>

            <form onSubmit={handleUploadPdf} className="upload-pdf-form">
              <div className="form-group">
                <label>Select Offline Enrollment Form (PDF)</label>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setPdfFile(e.target.files[0])}
                  required
                />
                <span className="field-hint">PDF format only. Maximum 15MB.</span>
              </div>

              <button type="submit" className="btn-upload-pdf" disabled={uploadingPdf}>
                {uploadingPdf ? 'Uploading to Storage...' : 'Upload & Publish Offline Form'}
              </button>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
