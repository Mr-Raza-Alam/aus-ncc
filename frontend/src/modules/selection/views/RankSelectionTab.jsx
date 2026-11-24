import React, { useState, useEffect, useCallback } from 'react';
import selectionApi from '../services/selectionApi';

export default function RankSelectionTab({ unit = '3AB', cycleYear = '2026-2027' }) {
  const [activeTab, setActiveTab] = useState('master'); // 'master' | 'r1' | 'r2' | 'settings'
  const [candidates, setCandidates] = useState([]);
  const [stats, setStats] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  // Filters
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Draft states
  const [r1Drafts, setR1Drafts] = useState({});
  const [r2Drafts, setR2Drafts] = useState({});
  const [allocationDrafts, setAllocationDrafts] = useState({});

  // Settings draft state
  const [settingsDraft, setSettingsDraft] = useState({
    p2R1Activities: [
      { id: 'p2_act_1', name: 'Drill Bearing & Turnout', maxScore: 40 },
      { id: 'p2_act_2', name: 'Physical Endurance / Run', maxScore: 30 },
      { id: 'p2_act_3', name: 'Command Voice & Words of Command', maxScore: 30 },
    ],
    p2R2MaxMarks: 50,
    p2Quota: {
      sd: { cpl: 1, lcpl: 2 },
      sw: { cpl: 1, lcpl: 2 },
    },
  });

  const [savingBatch, setSavingBatch] = useState(false);
  const [promulgating, setPromulgating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [isEditingRecords, setIsEditingRecords] = useState(false);

  // Helper to render Camps & Achievements as badges or 'None'
  const renderBadgesList = (rawVal, type = 'camp') => {
    if (!rawVal || !rawVal.trim()) {
      return <span className="empty-badge-pill">None</span>;
    }
    const items = rawVal
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length === 0) {
      return <span className="empty-badge-pill">None</span>;
    }
    return (
      <div className="badge-pill-container">
        {items.map((item, idx) => (
          <span
            key={idx}
            className={type === 'camp' ? 'badge-camp-item' : 'badge-achieve-item'}
          >
            {type === 'achieve' && '🏆 '}
            {item}
          </span>
        ))}
      </div>
    );
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await selectionApi.getRankCandidates({
        unit,
        cycleYear,
        gender: genderFilter,
        search: searchTerm,
      });

      if (res.success && res.data) {
        setCandidates(res.data.candidates || []);
        setStats(res.data.stats);
        setSettings(res.data.settings);

        if (res.data.settings) {
          setSettingsDraft({
            p2R1Activities: res.data.settings.p2R1Activities || [
              { id: 'p2_act_1', name: 'Drill Bearing & Turnout', maxScore: 40 },
              { id: 'p2_act_2', name: 'Physical Endurance / Run', maxScore: 30 },
              { id: 'p2_act_3', name: 'Command Voice & Words of Command', maxScore: 30 },
            ],
            p2R2MaxMarks: res.data.settings.p2R2MaxMarks || 50,
            p2Quota: res.data.settings.p2Quota || {
              sd: { cpl: 1, lcpl: 2 },
              sw: { cpl: 1, lcpl: 2 },
            },
          });
        }

        // Initialize local drafts
        const r1 = {};
        const r2 = {};
        const alloc = {};
        const activities = res.data.settings?.p2R1Activities || [];

        (res.data.candidates || []).forEach((c) => {
          // R1 draft — do not assume present beforehand if not evaluated
          const actObj = {};
          activities.forEach((act) => {
            const existingAct = c.r1Physical?.activities?.find((a) => a.id === act.id);
            actObj[act.id] = existingAct ? Number(existingAct.score) : 0;
          });
          r1[c._id] = {
            attended: Boolean(c.r1Physical?.attended),
            activities: actObj,
          };

          // R2 draft — do not assume present beforehand if not evaluated
          r2[c._id] = {
            attended: Boolean(c.r2Interview?.attended),
            marks: c.r2Interview?.marks || 0,
            notes: c.r2Interview?.notes || '',
          };

          // Allocation draft
          alloc[c._id] = {
            allocatedRank: c.allocatedRank || 'Cadet',
            camps: c.camps || '',
            achievements: c.achievements || '',
            attendancePercentage: c.attendancePercentage ?? 80,
          };
        });

        setR1Drafts(r1);
        setR2Drafts(r2);
        setAllocationDrafts(alloc);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Rank Selection records.');
    } finally {
      setLoading(false);
    }
  }, [unit, cycleYear, genderFilter, searchTerm]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync Cadets from Directory
  const handleSyncCadets = async () => {
    // If candidates already exist in the table, inform admin that records are synchronized
    if (candidates && candidates.length > 0) {
      setActionMessage('Records are already synchronized with Central Directory.');
      setTimeout(() => setActionMessage(''), 3000);
      return;
    }

    try {
      setSyncing(true);
      setError('');
      const res = await selectionApi.syncRankCandidates({ unit, cycleYear });
      if (res.success) {
        setActionMessage('2nd-Year Cadets successfully synchronized from Central Directory.');
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to sync 2nd-year cadets.');
    } finally {
      setSyncing(false);
    }
  };

  // Save R1 Scores
  const handleSaveR1 = async () => {
    try {
      setSavingBatch(true);
      setError('');
      setActionMessage('');

      const activities = settings?.p2R1Activities || [];
      const scores = Object.keys(r1Drafts).map((candidateId) => {
        const draft = r1Drafts[candidateId];
        const actArray = activities.map((act) => ({
          id: act.id,
          name: act.name,
          score: Number(draft.activities?.[act.id] || 0),
          maxScore: act.maxScore || 25,
        }));
        return {
          candidateId,
          attended: draft.attended,
          activities: actArray,
        };
      });

      const res = await selectionApi.batchSaveRankScores({
        round: 'r1',
        scores,
        unit,
        cycleYear,
      });

      if (res.success) {
        setActionMessage('✓ Round 1 (Physical Evaluation) scores saved successfully!');
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save Round 1 scores.');
    } finally {
      setSavingBatch(false);
    }
  };

  // Save R2 Scores
  const handleSaveR2 = async () => {
    try {
      setSavingBatch(true);
      setError('');
      setActionMessage('');

      const scores = Object.keys(r2Drafts).map((candidateId) => {
        const draft = r2Drafts[candidateId];
        return {
          candidateId,
          attended: draft.attended,
          marks: Number(draft.marks || 0),
          notes: draft.notes || '',
        };
      });

      const res = await selectionApi.batchSaveRankScores({
        round: 'r2',
        scores,
        unit,
        cycleYear,
      });

      if (res.success) {
        setActionMessage('✓ Round 2 (Interview Evaluation) scores saved successfully!');
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save Round 2 scores.');
    } finally {
      setSavingBatch(false);
    }
  };

  // Save Allocations & Past Records
  const handleSaveAllocations = async () => {
    try {
      setSavingBatch(true);
      setError('');
      setActionMessage('');

      const allocations = Object.keys(allocationDrafts).map((candidateId) => ({
        candidateId,
        ...allocationDrafts[candidateId],
      }));

      const res = await selectionApi.saveRankAllocations({
        allocations,
        unit,
        cycleYear,
      });

      if (res.success) {
        setActionMessage('✓ Rank allocations & past progress records saved successfully!');
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save rank allocations.');
    } finally {
      setSavingBatch(false);
    }
  };

  // Promulgate Ranks
  const handlePromulgate = async () => {
    const confirmPromulgate = window.confirm(
      'Are you sure you want to PROMULGATE these rank appointments to the Central Cadet Directory?\n\n' +
        'Authorized Quota (3 Assam Bn NCC):\n' +
        '• Senior Division (SD): 1 Corporal (CPL) + 2 Lance Corporals (LCPL)\n' +
        '• Senior Wing (SW): 1 Corporal (CPL) + 2 Lance Corporals (LCPL)\n\n' +
        'This will officially update each promoted cadet’s rank in the database.'
    );

    if (!confirmPromulgate) return;

    try {
      setPromulgating(true);
      setError('');
      setActionMessage('');

      await handleSaveAllocations();

      const res = await selectionApi.promulgateRanks({ unit, cycleYear });
      if (res.success) {
        setActionMessage(
          `🎖️ Official Promulgation Complete! ${res.data.promulgatedCount} cadet rank records updated in Central Directory.`
        );
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Rank Promulgation failed. Please verify quota rules.');
    } finally {
      setPromulgating(false);
    }
  };

  // Save Pipeline 2 Settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setSavingBatch(true);
      setError('');
      setActionMessage('');

      const res = await selectionApi.updatePipeline2Settings(settingsDraft, unit, cycleYear);
      if (res.success) {
        setActionMessage('✓ Physical activities & interview configuration saved successfully!');
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update settings.');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleAddActivity = () => {
    if (settingsDraft.p2R1Activities.length >= 4) return;
    const newId = `p2_act_${Date.now()}`;
    setSettingsDraft({
      ...settingsDraft,
      p2R1Activities: [
        ...settingsDraft.p2R1Activities,
        { id: newId, name: 'New Physical Activity', maxScore: 25 },
      ],
    });
  };

  const handleRemoveActivity = (id) => {
    if (settingsDraft.p2R1Activities.length <= 1) return;
    setSettingsDraft({
      ...settingsDraft,
      p2R1Activities: settingsDraft.p2R1Activities.filter((a) => a.id !== id),
    });
  };

  const handleActivityChange = (index, field, value) => {
    const updated = [...settingsDraft.p2R1Activities];
    updated[index] = { ...updated[index], [field]: value };
    setSettingsDraft({ ...settingsDraft, p2R1Activities: updated });
  };

  return (
    <div className="rank-selection-tab-content">
      {/* ── Action Alerts ─────────────────────────────────────── */}
      {actionMessage && <div className="admin-alert success">{actionMessage}</div>}
      {error && <div className="admin-alert error">{error}</div>}

      {/* ── 2nd Year Rank Quota Card ───────────────────────────── */}
      <div className="card rank-quota-clean-card no-print">
        <div className="quota-clean-inner">
          <div className="quota-info-block">
            <h3 className="quota-clean-title">2nd Year Rank Quota</h3>
            <div className="quota-details-grid">
              <div className="quota-line">
                <span className="quota-label">SD / SW:</span>
                <span className="quota-val">0 / 1 CPL</span>
              </div>
              <div className="quota-line">
                <span className="quota-label quota-indent"></span>
                <span className="quota-val">0 / 2 LCPL</span>
              </div>
              <div className="quota-total-line">
                <span className="quota-total-text">Total Rank: <strong>06</strong></span>
              </div>
            </div>
          </div>

          <div className="quota-action-block">
            <button
              type="button"
              onClick={handleSyncCadets}
              disabled={syncing}
              className="btn-sync-directory-clean"
              title="Synchronize 2nd-year cadets from Central Directory"
            >
              {syncing ? 'Syncing...' : 'Sync Cadet Directory'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Standard Sub-Tabs Navigation (Clean Text, No Emojis) ─ */}
      <div className="selection-tabs-nav no-print" style={{ marginBottom: '20px' }}>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'master' ? 'active' : ''}`}
          onClick={() => setActiveTab('master')}
        >
          Master Promotion Table
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'r1' ? 'active' : ''}`}
          onClick={() => setActiveTab('r1')}
        >
          Round 1: Physical Evaluation
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'r2' ? 'active' : ''}`}
          onClick={() => setActiveTab('r2')}
        >
          Round 2: Interview Evaluation
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          Activities Configuration
        </button>
      </div>

      {/* ── Tab Content: Master Promotion Table ─────────────────── */}
      {activeTab === 'master' && (
        <section className="tab-pane-card">
          <div className="scoring-toolbar-header">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--navy, #002147)' }}>
                Master Promotion &amp; Merit Table
              </h3>
            </div>

            {/* Official Action Toolbar: [ PDF ] [ Save as Draft ] [ Promulgate Rank to Directory ] */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                className="btn-quick-export btn-pdf"
                title="Print Promotion Order Sheet (PDF)"
              >
                PDF
              </button>

              <button
                type="button"
                onClick={handleSaveAllocations}
                disabled={savingBatch}
                className="btn-quick-export btn-draft"
                title="Save current rank allocations without publishing"
              >
                {savingBatch ? 'Saving...' : 'Save as Draft'}
              </button>

              <button
                type="button"
                onClick={handlePromulgate}
                disabled={promulgating}
                className="btn-promulgate-gazette"
                title="Promulgate approved appointments to Central Directory"
              >
                {promulgating ? 'Promulgating...' : 'Promulgate Rank to Directory'}
              </button>
            </div>
          </div>

          {/* Unified Controls & Filter Bar: Filters (Left) + View Mode Toggle (Right) */}
          <div className="table-controls-bar">
            <div className="filters-group">
              <label>Wing:</label>
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.85rem',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  background: '#ffffff',
                }}
              >
                <option value="ALL">All Wings (SD &amp; SW)</option>
                <option value="SD">Senior Division (SD - Male)</option>
                <option value="SW">Senior Wing (SW - Female)</option>
              </select>

              <div className="search-group">
                <input
                  type="text"
                  placeholder="Search Name or Regt No..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.85rem',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    width: '230px',
                  }}
                />
              </div>
            </div>

            {/* Segmented View Mode Toggle: shifted strictly to Right Corner */}
            <div className="segmented-view-toggle" title="Switch between visual badges and edit input for camps/achievements">
              <button
                type="button"
                className={`segmented-toggle-btn ${!isEditingRecords ? 'active' : ''}`}
                onClick={() => setIsEditingRecords(false)}
              >
                Badges
              </button>
              <button
                type="button"
                className={`segmented-toggle-btn ${isEditingRecords ? 'active' : ''}`}
                onClick={() => setIsEditingRecords(true)}
              >
                Edit Records
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="table-responsive">
            <table className="modern-table master-table">
              <thead>
                <tr>
                  <th>Regimental No</th>
                  <th>Cadet Name</th>
                  <th>Gender / Wing</th>
                  <th>Academic Dept</th>
                  <th style={{ textAlign: 'center' }} title="Synced from Service 01 Attendance Board">Parade Attd %</th>
                  <th>Camps Attended</th>
                  <th>Key Achievements</th>
                  <th style={{ textAlign: 'center' }}>R1 Physical</th>
                  <th style={{ textAlign: 'center' }}>R2 Interview</th>
                  <th style={{ textAlign: 'center' }}>Total Merit</th>
                  <th style={{ textAlign: 'center', minWidth: '160px' }}>CTO Rank Assignment</th>
                </tr>
              </thead>
              <tbody>
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan="11" className="empty-table-state">
                      No 2nd-year cadets found in current view. Click <strong>🔄 Sync Cadet Directory</strong> above to refresh.
                    </td>
                  </tr>
                ) : (
                  candidates.map((c) => {
                    const alloc = allocationDrafts[c._id] || {
                      allocatedRank: c.allocatedRank || 'Cadet',
                      camps: c.camps || '',
                      achievements: c.achievements || '',
                      attendancePercentage: c.attendancePercentage ?? 80,
                    };

                    const isHighAttd = alloc.attendancePercentage >= 75;

                    return (
                      <tr key={c._id} className={c.promulgated ? 'row-enrolled' : ''}>
                        <td>
                          <strong>{c.regimentalNo}</strong>
                        </td>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td>
                          <span className={`badge ${c.gender === 'SD' ? 'badge-sd' : 'badge-sw'}`}>
                            {c.gender === 'SD' ? 'Senior Div (SD)' : 'Senior Wing (SW)'}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.85rem' }}>{c.department || '—'}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.82rem',
                              fontWeight: '700',
                              background: isHighAttd ? '#dcfce7' : '#fef3c7',
                              color: isHighAttd ? '#166534' : '#b45309',
                            }}
                            title="Live parade attendance % synced from Service 01 Attendance Board"
                          >
                            {alloc.attendancePercentage}%
                          </span>
                        </td>
                        <td>
                          {isEditingRecords ? (
                            <input
                              type="text"
                              value={alloc.camps}
                              onChange={(e) =>
                                setAllocationDrafts({
                                  ...allocationDrafts,
                                  [c._id]: { ...alloc, camps: e.target.value },
                                })
                              }
                              placeholder="e.g. CATC-45, EBSB"
                              style={{
                                padding: '4px 8px',
                                fontSize: '0.82rem',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                width: '100%',
                                minWidth: '130px',
                              }}
                            />
                          ) : (
                            renderBadgesList(alloc.camps, 'camp')
                          )}
                        </td>
                        <td>
                          {isEditingRecords ? (
                            <input
                              type="text"
                              value={alloc.achievements}
                              onChange={(e) =>
                                setAllocationDrafts({
                                  ...allocationDrafts,
                                  [c._id]: { ...alloc, achievements: e.target.value },
                                })
                              }
                              placeholder="e.g. Best Cadet, Football Winner"
                              style={{
                                padding: '4px 8px',
                                fontSize: '0.82rem',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                width: '100%',
                                minWidth: '130px',
                              }}
                            />
                          ) : (
                            renderBadgesList(alloc.achievements, 'achieve')
                          )}
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: '700', color: 'var(--navy, #1a237e)' }}>
                          {c.r1Physical?.attended ? `${c.r1Physical.totalScore} pts` : 'Absent'}
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: '700', color: 'var(--navy, #1a237e)' }}>
                          {c.r2Interview?.attended ? `${c.r2Interview.marks} / ${c.r2Interview.maxMarks || 50}` : 'Absent'}
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: '900', fontSize: '1.05rem', color: '#1e3a8a' }}>
                          {c.totalMeritScore ?? 0}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <select
                            value={alloc.allocatedRank}
                            onChange={(e) =>
                              setAllocationDrafts({
                                ...allocationDrafts,
                                [c._id]: { ...alloc, allocatedRank: e.target.value },
                              })
                            }
                            style={{
                              padding: '6px 10px',
                              fontSize: '0.86rem',
                              fontWeight: '700',
                              borderRadius: '4px',
                              border:
                                alloc.allocatedRank === 'CPL'
                                  ? '2px solid #b45309'
                                  : alloc.allocatedRank === 'LCPL'
                                  ? '2px solid #16a34a'
                                  : '1px solid #cbd5e1',
                              background:
                                alloc.allocatedRank === 'CPL'
                                  ? '#fef3c7'
                                  : alloc.allocatedRank === 'LCPL'
                                  ? '#dcfce7'
                                  : '#ffffff',
                              color:
                                alloc.allocatedRank === 'CPL'
                                  ? '#92400e'
                                  : alloc.allocatedRank === 'LCPL'
                                  ? '#166534'
                                  : '#334155',
                              cursor: 'pointer',
                            }}
                          >
                            <option value="Cadet">Cadet (Retain)</option>
                            <option value="LCPL">Lance Corporal (LCPL)</option>
                            <option value="CPL">Corporal (CPL)</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── Tab Content: Round 1 Physical Test ───────────────────── */}
      {activeTab === 'r1' && (
        <section className="tab-pane-card">
          <div className="scoring-toolbar-header">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--navy, #1a237e)' }}>
                Round 1: Physical Evaluation &amp; Drill Bearing
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                Enter scores for each configured trial activity. Total Round 1 score auto-calculates upon entry.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveR1}
              disabled={savingBatch}
              className="btn-batch-save-primary"
            >
              {savingBatch ? 'Saving...' : 'Save as Draft'}
            </button>
          </div>

          <div className="table-responsive">
            <table className="modern-table">
              <thead>
                <tr>
                  <th style={{ width: '140px' }}>Regimental No</th>
                  <th>Cadet Name</th>
                  <th style={{ width: '80px', textAlign: 'center' }}>Wing</th>
                  <th style={{ width: '65px', textAlign: 'center' }}>Attd</th>
                  {(settings?.p2R1Activities || []).map((act) => (
                    <th key={act.id} style={{ textAlign: 'center' }}>
                      {act.name} <br />
                      <span style={{ fontSize: '0.75rem', fontWeight: '400', color: '#64748b' }}>
                        (Max {act.maxScore})
                      </span>
                    </th>
                  ))}
                  <th style={{ textAlign: 'center', width: '110px' }}>R1 Total</th>
                </tr>
              </thead>
              <tbody>
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="empty-table-state">
                      No 2nd-year cadets found.
                    </td>
                  </tr>
                ) : (
                  candidates.map((c) => {
                    const draft = r1Drafts[c._id] || { attended: false, activities: {} };
                    const activities = settings?.p2R1Activities || [];

                    const totalCalc = activities.reduce((sum, act) => {
                      return sum + (draft.attended ? Number(draft.activities?.[act.id] || 0) : 0);
                    }, 0);

                    return (
                      <tr key={c._id}>
                        <td>
                          <strong>{c.regimentalNo}</strong>
                        </td>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`badge ${c.gender === 'SD' ? 'badge-sd' : 'badge-sw'}`}>
                            {c.gender}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() =>
                              setR1Drafts({
                                ...r1Drafts,
                                [c._id]: { ...draft, attended: !draft.attended },
                              })
                            }
                            className={`attd-toggle-pill ${draft.attended ? 'present' : 'absent'}`}
                            title={draft.attended ? 'Mark Absent (A)' : 'Mark Present (P)'}
                          >
                            {draft.attended ? 'P' : 'A'}
                          </button>
                        </td>
                        {activities.map((act) => (
                          <td key={act.id} style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              min="0"
                              max={act.maxScore || 50}
                              disabled={!draft.attended}
                              value={draft.activities?.[act.id] ?? 0}
                              onChange={(e) => {
                                const val = Math.max(
                                  0,
                                  Math.min(Number(e.target.value) || 0, act.maxScore || 50)
                                );
                                setR1Drafts({
                                  ...r1Drafts,
                                  [c._id]: {
                                    ...draft,
                                    activities: {
                                      ...draft.activities,
                                      [act.id]: val,
                                    },
                                  },
                                });
                              }}
                              style={{
                                width: '70px',
                                padding: '6px',
                                textAlign: 'center',
                                fontSize: '0.9rem',
                                fontWeight: '700',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                              }}
                            />
                          </td>
                        ))}
                        <td style={{ textAlign: 'center', fontWeight: '900', fontSize: '1.05rem', color: 'var(--navy, #1a237e)' }}>
                          {draft.attended ? `${totalCalc} pts` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── Tab Content: Round 2 Interview ───────────────────────── */}
      {activeTab === 'r2' && (
        <section className="tab-pane-card">
          <div className="scoring-toolbar-header">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--navy, #1a237e)' }}>
                Round 2: Interview Evaluation &amp; Officer Bearing
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                Officer assessment of command voice and motivation. Maximum Marks: {settings?.p2R2MaxMarks || 50}.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveR2}
              disabled={savingBatch}
              className="btn-batch-save-primary"
            >
              {savingBatch ? 'Saving...' : 'Save as Draft'}
            </button>
          </div>

          <div className="table-responsive">
            <table className="modern-table">
              <thead>
                <tr>
                  <th style={{ width: '140px' }}>Regimental No</th>
                  <th>Cadet Name</th>
                  <th style={{ width: '80px', textAlign: 'center' }}>Wing</th>
                  <th style={{ width: '65px', textAlign: 'center' }}>Attd</th>
                  <th style={{ textAlign: 'center', width: '140px' }}>
                    Interview Marks <br />
                    <span style={{ fontSize: '0.75rem', fontWeight: '400', color: '#64748b' }}>
                      (Max {settings?.p2R2MaxMarks || 50})
                    </span>
                  </th>
                  <th>Officer Observation Notes</th>
                </tr>
              </thead>
              <tbody>
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="empty-table-state">
                      No 2nd-year cadets found.
                    </td>
                  </tr>
                ) : (
                  candidates.map((c) => {
                    const draft = r2Drafts[c._id] || { attended: false, marks: 0, notes: '' };
                    const maxMarks = settings?.p2R2MaxMarks || 50;

                    return (
                      <tr key={c._id}>
                        <td>
                          <strong>{c.regimentalNo}</strong>
                        </td>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`badge ${c.gender === 'SD' ? 'badge-sd' : 'badge-sw'}`}>
                            {c.gender}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() =>
                              setR2Drafts({
                                ...r2Drafts,
                                [c._id]: { ...draft, attended: !draft.attended },
                              })
                            }
                            className={`attd-toggle-pill ${draft.attended ? 'present' : 'absent'}`}
                            title={draft.attended ? 'Mark Absent (A)' : 'Mark Present (P)'}
                          >
                            {draft.attended ? 'P' : 'A'}
                          </button>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="number"
                            min="0"
                            max={maxMarks}
                            disabled={!draft.attended}
                            value={draft.marks}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(Number(e.target.value) || 0, maxMarks));
                              setR2Drafts({
                                ...r2Drafts,
                                [c._id]: { ...draft, marks: val },
                              });
                            }}
                            style={{
                              width: '75px',
                              padding: '6px',
                              textAlign: 'center',
                              fontSize: '0.9rem',
                              fontWeight: '700',
                              border: '1px solid #cbd5e1',
                              borderRadius: '4px',
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            disabled={!draft.attended}
                            placeholder="e.g. Good command voice, disciplined bearing, RDC aspirant..."
                            value={draft.notes}
                            onChange={(e) =>
                              setR2Drafts({
                                ...r2Drafts,
                                [c._id]: { ...draft, notes: e.target.value },
                              })
                            }
                            style={{
                              width: '100%',
                              padding: '6px 10px',
                              fontSize: '0.85rem',
                              border: '1px solid #cbd5e1',
                              borderRadius: '4px',
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── Tab Content: Activities Configuration (Zero Redundant Quota Box) ─ */}
      {activeTab === 'settings' && (
        <section className="tab-pane-card">
          <div className="scoring-toolbar-header">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--navy, #1a237e)' }}>
                Physical Activities &amp; Interview Configuration
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                Customize the physical trial activities and maximum interview marks evaluated on AU Ground.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveSettings} className="settings-form-layout" style={{ maxWidth: '780px', marginTop: '16px' }}>
            {/* Dynamic Physical Activities */}
            <div className="settings-section-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', color: 'var(--navy, #1a237e)' }}>
                    Round 1 Physical Trial Activities (1 to 4)
                  </h4>
                  <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Activity names and maximum points evaluated during Round 1.
                  </p>
                </div>
                {settingsDraft.p2R1Activities.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddActivity}
                    className="btn"
                    style={{
                      padding: '5px 12px',
                      fontSize: '0.82rem',
                      background: 'var(--navy, #1a237e)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    + Add Activity
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {settingsDraft.p2R1Activities.map((act, index) => (
                  <div
                    key={act.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      background: '#f8fafc',
                      padding: '10px 14px',
                      borderRadius: '6px',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <span style={{ fontWeight: '700', color: '#64748b', minWidth: '24px' }}>
                      #{index + 1}
                    </span>
                    <input
                      type="text"
                      value={act.name}
                      onChange={(e) => handleActivityChange(index, 'name', e.target.value)}
                      placeholder="Activity Name (e.g. Drill Bearing)"
                      style={{
                        flex: 1,
                        padding: '6px 10px',
                        fontSize: '0.88rem',
                        border: '1px solid #cbd5e1',
                        borderRadius: '4px',
                      }}
                      required
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.82rem', color: '#475569' }}>Max Pts:</span>
                      <input
                        type="number"
                        min="5"
                        max="100"
                        value={act.maxScore}
                        onChange={(e) =>
                          handleActivityChange(index, 'maxScore', Number(e.target.value) || 25)
                        }
                        style={{
                          width: '70px',
                          padding: '6px',
                          textAlign: 'center',
                          fontSize: '0.88rem',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                        }}
                        required
                      />
                    </div>
                    {settingsDraft.p2R1Activities.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveActivity(act.id)}
                        className="btn"
                        style={{
                          padding: '4px 8px',
                          color: '#dc2626',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '1rem',
                        }}
                        title="Remove activity"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Round 2 Max Marks */}
            <div className="settings-section-card" style={{ marginTop: '20px' }}>
              <h4 style={{ margin: '0 0 4px', fontSize: '1rem', color: 'var(--navy, #1a237e)' }}>
                Round 2 Interview Configuration
              </h4>
              <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: '#64748b' }}>
                Set maximum marks for the officer interview assessment.
              </p>
              <div style={{ maxWidth: '240px' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: '600', color: '#475569' }}>
                  Interview Maximum Marks:
                </label>
                <input
                  type="number"
                  min="10"
                  max="100"
                  value={settingsDraft.p2R2MaxMarks}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      p2R2MaxMarks: Number(e.target.value) || 50,
                    })
                  }
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    fontSize: '0.9rem',
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    marginTop: '4px',
                  }}
                  required
                />
              </div>
            </div>

            <div style={{ marginTop: '20px' }}>
              <button
                type="submit"
                disabled={savingBatch}
                className="btn-primary-action"
                style={{ padding: '10px 22px', fontSize: '0.95rem' }}
              >
                {savingBatch ? 'Saving...' : '💾 Save Activities Configuration'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ── Official Print Promulgation Order Sheet Modal ───────── */}
      {showPrintModal && (
        <div
          className="print-modal-overlay"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
          }}
        >
          <div
            className="print-modal-container"
            style={{
              background: '#ffffff',
              borderRadius: '8px',
              maxWidth: '850px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '24px',
              boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
            }}
          >
            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '18px' }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-primary-action"
                style={{ background: 'var(--navy, #1a237e)' }}
              >
                🖨️ Send to Printer (PDF)
              </button>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="btn"
                style={{
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  padding: '6px 14px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: '600',
                }}
              >
                ✕ Close
              </button>
            </div>

            {/* Document Content */}
            <div
              id="printable-promulgation-sheet"
              style={{
                fontFamily: "'Times New Roman', Times, serif",
                color: '#000000',
                padding: '16px',
                border: '1px solid #000',
              }}
            >
              <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '12px' }}>
                <h2 style={{ margin: '0', fontSize: '1.4rem', textTransform: 'uppercase' }}>
                  3 Assam Battalion NCC, Silchar
                </h2>
                <h3 style={{ margin: '4px 0', fontSize: '1.15rem' }}>
                  Assam University Silchar — NCC Caretaker Unit
                </h3>
                <h4 style={{ margin: '6px 0 0', textDecoration: 'underline', fontSize: '1.05rem' }}>
                  BATTALION ORDER: PROMULGATION OF CADET APPOINTMENTS &amp; RANKS (2ND-YEAR)
                </h4>
                <p style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>
                  Training Cycle: {cycleYear} • Promulgation Date: {new Date().toLocaleDateString('en-GB')}
                </p>
              </div>

              <div style={{ margin: '16px 0 12px', fontSize: '0.92rem', lineHeight: '1.6' }}>
                <p style={{ margin: 0 }}>
                  In accordance with NCC Act &amp; Rules and pursuant to the selection trials conducted on Assam University Sports Ground, the following 2nd-year cadets are officially promoted to Non-Commissioned Officer (NCO) appointments in 3 Assam Bn NCC:
                </p>
              </div>

              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '0.88rem',
                  marginTop: '12px',
                }}
              >
                <thead>
                  <tr style={{ background: '#f5f5f5', borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
                    <th style={{ padding: '6px 8px', textAlign: 'left', border: '1px solid #000' }}>S.No</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', border: '1px solid #000' }}>Regimental No</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', border: '1px solid #000' }}>Cadet Name</th>
                    <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #000' }}>Wing</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', border: '1px solid #000' }}>Promoted Rank</th>
                    <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #000' }}>Merit Pts</th>
                    <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #000' }}>Attd %</th>
                  </tr>
                </thead>
                <tbody>
                  {candidates
                    .filter((c) => (allocationDrafts[c._id]?.allocatedRank || c.allocatedRank) !== 'Cadet')
                    .map((c, idx) => {
                      const rank = allocationDrafts[c._id]?.allocatedRank || c.allocatedRank;
                      return (
                        <tr key={c._id} style={{ borderBottom: '1px solid #000' }}>
                          <td style={{ padding: '6px 8px', border: '1px solid #000' }}>{idx + 1}</td>
                          <td style={{ padding: '6px 8px', border: '1px solid #000', fontWeight: 'bold' }}>
                            {c.regimentalNo}
                          </td>
                          <td style={{ padding: '6px 8px', border: '1px solid #000' }}>{c.name}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #000' }}>
                            {c.gender}
                          </td>
                          <td style={{ padding: '6px 8px', border: '1px solid #000', fontWeight: 'bold' }}>
                            {rank === 'CPL' ? 'Corporal (CPL)' : 'Lance Corporal (LCPL)'}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #000' }}>
                            {c.totalMeritScore}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #000' }}>
                            {c.attendancePercentage}%
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              {/* Signature Blocks */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: '50px',
                  paddingTop: '20px',
                }}
              >
                <div style={{ textAlign: 'center', width: '220px' }}>
                  <div style={{ borderBottom: '1px solid #000', height: '36px' }}></div>
                  <p style={{ margin: '6px 0 0', fontWeight: 'bold', fontSize: '0.88rem' }}>
                    Senior Under Officer (SUO)
                  </p>
                  <p style={{ margin: 0, fontSize: '0.78rem' }}>3 Assam Bn NCC, Silchar</p>
                </div>

                <div style={{ textAlign: 'center', width: '220px' }}>
                  <div style={{ borderBottom: '1px solid #000', height: '36px' }}></div>
                  <p style={{ margin: '6px 0 0', fontWeight: 'bold', fontSize: '0.88rem' }}>
                    Care Taker Officer (CTO Sir)
                  </p>
                  <p style={{ margin: 0, fontSize: '0.78rem' }}>Assam University Silchar</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
