import React, { useState, useEffect, useCallback, useRef } from 'react';
import selectionApi from '../services/selectionApi';
import WingFilter from '../../../components/WingFilter/WingFilter';
import { formatDateIST } from '../../../shared/utils/dateTime';

export default function RankSelectionTab({ unit = '3AB', cycleYear = '2026-2027', refreshTrigger = 0 }) {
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
  const [notifyPromotedByEmail, setNotifyPromotedByEmail] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [rankConfirmModal, setRankConfirmModal] = useState(null); // null | '2nd' | '3rd'
  const [confirmPreviewRows, setConfirmPreviewRows] = useState([]);
  const [confirmPreviewLoading, setConfirmPreviewLoading] = useState(false);
  const actionsMenuRef = useRef(null);
  const [rankYear, setRankYear] = useState('2nd'); // '2nd' | '3rd'

  useEffect(() => {
    if (!actionsMenuOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target)) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [actionsMenuOpen]);
  const [thirdYearCadets, setThirdYearCadets] = useState([]);
  const [thirdYearDrafts, setThirdYearDrafts] = useState({});
  const [thirdYearLoading, setThirdYearLoading] = useState(false);
  const [thirdYearSearch, setThirdYearSearch] = useState('');
  const [thirdYearWingFilter, setThirdYearWingFilter] = useState('ALL');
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
            attendancePercentage: c.attendancePercentage ?? null,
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
  }, [loadData, refreshTrigger]);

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

  // Save 2nd-Year Ranks to Central Directory (confirmed via modal)
  const executeSaveSecondYearRanks = async () => {
    try {
      setPromulgating(true);
      setError('');
      setActionMessage('');

      await handleSaveAllocations();

      const res = await selectionApi.promulgateRanks({
        unit,
        cycleYear,
        notifyByEmail: notifyPromotedByEmail,
      });
      if (res.success) {
        const mailInfo = res.data?.emailNotification;
        const mailSuffix = mailInfo
          ? mailInfo.error
            ? ` (Email error: ${mailInfo.error})`
            : ` • Email sent to ${mailInfo.sent} promoted cadet(s)${mailInfo.skipped ? ` (${mailInfo.skipped} skipped)` : ''}.`
          : '';
        setActionMessage(
          `Ranks saved! ${res.data.promulgatedCount} cadet rank record(s) updated in Central Directory.${mailSuffix}`
        );
        setNotifyPromotedByEmail(false);
        setRankConfirmModal(null);
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save ranks. Please verify quota rules.');
    } finally {
      setPromulgating(false);
    }
  };

  // Load 3rd-year cadets directly from Central Directory when 3rd-year view is active
  const loadThirdYearCadets = useCallback(async () => {
    try {
      setThirdYearLoading(true);
      const res = await selectionApi.getThirdYearRankCadets({ unit, search: thirdYearSearch });
      if (res.success) {
        const list = res.data || [];
        setThirdYearCadets(list);
        const drafts = {};
        list.forEach((c) => {
          drafts[c._id] = c.rank || 'Cadet';
        });
        setThirdYearDrafts(drafts);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load 3rd-year cadets.');
    } finally {
      setThirdYearLoading(false);
    }
  }, [unit, thirdYearSearch]);

  useEffect(() => {
    if (activeTab === 'master' && rankYear === '3rd') {
      loadThirdYearCadets();
    }
  }, [activeTab, rankYear, loadThirdYearCadets]);

  const thirdYearChanges = thirdYearCadets
    .filter((c) => thirdYearDrafts[c._id] && thirdYearDrafts[c._id] !== (c.rank || 'Cadet'))
    .map((c) => ({ cadetId: c._id, rank: thirdYearDrafts[c._id] }));

  const visibleThirdYearCadets =
    thirdYearWingFilter === 'ALL'
      ? thirdYearCadets
      : thirdYearCadets.filter((c) => String(c.gender || '').toUpperCase() === thirdYearWingFilter);

  const openSaveRanksModal = async (year) => {
    setNotifyPromotedByEmail(false);
    setRankConfirmModal(year);

    if (year === '3rd') {
      const changeMap = new Map(thirdYearChanges.map((u) => [u.cadetId, u.rank]));
      const rows = thirdYearCadets
        .filter((c) => changeMap.has(c._id))
        .map((c) => ({
          id: c._id,
          name: c.name,
          gender: String(c.gender || 'SD').toUpperCase(),
          rank: changeMap.get(c._id),
        }));
      setConfirmPreviewRows(rows);
      setConfirmPreviewLoading(false);
      return;
    }

    // 2nd Year: always show BOTH SD and SW even if the table filter behind the modal is narrow
    let sourceCandidates = candidates;
    if (genderFilter !== 'ALL' || searchTerm.trim()) {
      setConfirmPreviewLoading(true);
      try {
        const res = await selectionApi.getRankCandidates({
          unit,
          cycleYear,
          gender: 'ALL',
          search: '',
        });
        if (res.success && Array.isArray(res.data?.candidates)) {
          sourceCandidates = res.data.candidates;
        }
      } catch {
        // Fallback to currently loaded candidates if preview refresh fails
      } finally {
        setConfirmPreviewLoading(false);
      }
    } else {
      setConfirmPreviewLoading(false);
    }

    const rows = sourceCandidates
      .map((c) => ({
        id: c._id,
        name: c.name,
        gender: String(c.gender || 'SD').toUpperCase(),
        rank: allocationDrafts[c._id]?.allocatedRank || c.allocatedRank || 'Cadet',
      }))
      .filter((r) => r.rank && r.rank !== 'Cadet');
    setConfirmPreviewRows(rows);
  };

  const executeSaveThirdYearRanks = async () => {
    if (thirdYearChanges.length === 0) return;

    try {
      setPromulgating(true);
      setError('');
      setActionMessage('');
      const res = await selectionApi.promulgateThirdYearRanks({
        unit,
        updates: thirdYearChanges,
        notifyByEmail: notifyPromotedByEmail,
      });
      if (res.success) {
        const mailInfo = res.data?.emailNotification;
        const mailSuffix = mailInfo
          ? ` • Email sent to ${mailInfo.sent} cadet(s)${mailInfo.skipped ? ` (${mailInfo.skipped} skipped)` : ''}.`
          : '';
        setActionMessage(`${res.data.updatedCount} 3rd-year rank(s) saved successfully.${mailSuffix}`);
        setNotifyPromotedByEmail(false);
        setRankConfirmModal(null);
        await loadThirdYearCadets();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update 3rd-year ranks.');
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

      {/* ── Top Cohort Switcher: Pick Batch First ─────────────── */}
      <div
        className="no-print"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '16px',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            background: '#e2e8f0',
            borderRadius: '8px',
            padding: '3px',
            gap: '2px',
          }}
        >
          <button
            type="button"
            onClick={() => setRankYear('2nd')}
            style={{
              border: 'none',
              borderRadius: '6px',
              padding: '6px 14px',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: rankYear === '2nd' ? '#1a237e' : 'transparent',
              color: rankYear === '2nd' ? '#ffffff' : '#334155',
            }}
          >
            2nd Year
          </button>
          <button
            type="button"
            onClick={() => {
              setRankYear('3rd');
              setActiveTab('master');
            }}
            style={{
              border: 'none',
              borderRadius: '6px',
              padding: '6px 14px',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: rankYear === '3rd' ? '#1a237e' : 'transparent',
              color: rankYear === '3rd' ? '#ffffff' : '#334155',
            }}
          >
            3rd Year
          </button>
        </div>
      </div>

      {/* ── 2nd-Year Rounds Bar (hidden for 3rd-Year direct allotment) ── */}
      {rankYear === '2nd' && (
        <div className="selection-tabs-nav no-print" style={{ marginBottom: '20px' }}>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'master' ? 'active' : ''}`}
            onClick={() => setActiveTab('master')}
          >
            Rank Table
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'r1' ? 'active' : ''}`}
            onClick={() => setActiveTab('r1')}
          >
            Physical Test
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'r2' ? 'active' : ''}`}
            onClick={() => setActiveTab('r2')}
          >
            Interview
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            Rank Setting
          </button>
        </div>
      )}

      {/* ── Tab Content: Rank Table (2nd Year / 3rd Year) ── */}
      {activeTab === 'master' && (
        <section className="tab-pane-card">
          <div className="scoring-toolbar-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--navy, #002147)' }}>
                {rankYear === '2nd' ? '2nd-Year Rank Merit' : '3rd-Year Rank Allotment'}
              </h3>
            </div>

            {/* Official Action Toolbar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {rankYear === '2nd' ? (
                <div ref={actionsMenuRef} style={{ position: 'relative' }}>
                  <button
                    type="button"
                    className="btn-promulgate-gazette"
                    disabled={savingBatch || promulgating}
                    onClick={() => setActionsMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={actionsMenuOpen}
                  >
                    Actions ▾
                  </button>

                  {actionsMenuOpen && (
                    <div className="rank-actions-menu" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        className="rank-actions-item"
                        disabled={savingBatch}
                        onClick={() => {
                          setActionsMenuOpen(false);
                          handleSaveAllocations();
                        }}
                      >
                        {savingBatch ? 'Saving Draft…' : 'Save Draft'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="rank-actions-item primary"
                        disabled={promulgating}
                        onClick={() => {
                          setActionsMenuOpen(false);
                          openSaveRanksModal('2nd');
                        }}
                      >
                        Save Ranks
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="rank-actions-item"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          setShowPrintModal(true);
                        }}
                      >
                        Export PDF
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openSaveRanksModal('3rd')}
                  disabled={promulgating || thirdYearChanges.length === 0}
                  className="btn-promulgate-gazette"
                  title="Save changed 3rd-year ranks to Central Cadet Directory"
                >
                  {promulgating ? 'Saving…' : `Save Ranks (${thirdYearChanges.length})`}
                </button>
              )}
            </div>
          </div>

          {rankYear === '3rd' ? (
            <div style={{ marginTop: '12px' }}>
              <div className="table-controls-bar" style={{ marginBottom: '12px', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <WingFilter
                  id="rank-3rd-wing-filter"
                  value={thirdYearWingFilter}
                  onChange={setThirdYearWingFilter}
                />
                <div className="search-group">
                  <input
                    type="text"
                    placeholder="Search Reg. No. or Name..."
                    value={thirdYearSearch}
                    onChange={(e) => setThirdYearSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="selection-table-wrapper">
                <table className="selection-table">
                  <thead>
                    <tr>
                      <th style={{ width: '28%' }}>Reg. No.</th>
                      <th style={{ width: '42%' }}>Name</th>
                      <th style={{ width: '30%' }}>Rank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {thirdYearLoading ? (
                      <tr>
                        <td colSpan={3} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                          Loading 3rd-year cadets...
                        </td>
                      </tr>
                    ) : visibleThirdYearCadets.length === 0 ? (
                      <tr>
                        <td colSpan={3} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                          No active 3rd-year cadets found for this filter.
                        </td>
                      </tr>
                    ) : (
                      visibleThirdYearCadets.map((c) => {
                        const currentRank = c.rank || 'Cadet';
                        const selectedRank = thirdYearDrafts[c._id] ?? currentRank;
                        const isChanged = selectedRank !== currentRank;
                        const rankOptions = Array.from(
                          new Set([currentRank, 'SUO', 'JUO', 'CSM', 'CQMS', 'SGT'])
                        );
                        return (
                          <tr key={c._id} style={isChanged ? { background: '#eef2ff' } : undefined}>
                            <td style={{ fontWeight: 600 }}>{c.regimentalNo || '—'}</td>
                            <td>{c.name}</td>
                            <td>
                              <select
                                value={selectedRank}
                                onChange={(e) =>
                                  setThirdYearDrafts((prev) => ({
                                    ...prev,
                                    [c._id]: e.target.value,
                                  }))
                                }
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  border: isChanged ? '1.5px solid #1a237e' : '1px solid #cbd5e1',
                                  fontWeight: isChanged ? 700 : 500,
                                  minWidth: '130px',
                                }}
                              >
                                {rankOptions.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
          <>

          {/* Unified Controls & Filter Bar: Filters (Left) + View Mode Toggle (Right) */}
          <div className="table-controls-bar">
            <div className="filters-group">
              <WingFilter
                id="rank-2nd-wing-filter"
                value={genderFilter}
                onChange={setGenderFilter}
              />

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
                  <th>Regt. No</th>
                  <th>Name</th>
                  <th style={{ textAlign: 'center' }} title="Synced from Service 01 Attendance Board">Attd %</th>
                  <th>Camps</th>
                  <th>Achievements</th>
                  <th style={{ textAlign: 'center' }}>Physical</th>
                  <th style={{ textAlign: 'center' }}>Interview</th>
                  <th style={{ textAlign: 'center' }}>Total</th>
                  <th style={{ textAlign: 'center', minWidth: '120px' }}>Rank</th>
                </tr>
              </thead>
              <tbody>
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="empty-table-state">
                      No 2nd-year cadets found in current view. Click <strong>Sync Cadet Record</strong> above to refresh.
                    </td>
                  </tr>
                ) : (
                  candidates.map((c) => {
                    const alloc = allocationDrafts[c._id] || {
                      allocatedRank: c.allocatedRank || 'Cadet',
                      camps: c.camps || '',
                      achievements: c.achievements || '',
                      attendancePercentage: c.attendancePercentage ?? null,
                    };

                    const hasAttd = alloc.attendancePercentage !== null && alloc.attendancePercentage !== undefined;
                    const isHighAttd = hasAttd && alloc.attendancePercentage >= 75;

                    return (
                      <tr key={c._id} className={c.promulgated ? 'row-enrolled' : ''}>
                        <td>
                          <strong>{c.regimentalNo}</strong>
                        </td>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.82rem',
                              fontWeight: '700',
                              background: !hasAttd ? '#f1f5f9' : isHighAttd ? '#dcfce7' : '#fef3c7',
                              color: !hasAttd ? '#64748b' : isHighAttd ? '#166534' : '#b45309',
                            }}
                            title={
                              hasAttd
                                ? 'Live parade attendance % synced from Attendance Board'
                                : 'No closed classes recorded yet'
                            }
                          >
                            {hasAttd ? `${alloc.attendancePercentage}%` : '—'}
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
                            <option value="Cadet">Cadet</option>
                            <option value="LCPL">LCPL</option>
                            <option value="CPL">CPL</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </>
          )}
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
                  <th style={{ width: '150px' }}>Regt. No</th>
                  <th>Name</th>
                  <th style={{ width: '65px', textAlign: 'center' }}>Attd</th>
                  {(settings?.p2R1Activities || []).map((act) => (
                    <th key={act.id} style={{ textAlign: 'center' }}>
                      {act.name} <br />
                      <span style={{ fontSize: '0.75rem', fontWeight: '400', color: '#64748b' }}>
                        (Max {act.maxScore})
                      </span>
                    </th>
                  ))}
                  <th style={{ textAlign: 'center', width: '110px' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="empty-table-state">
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
                  <th style={{ width: '160px' }}>Regt. No</th>
                  <th>Name</th>
                  <th style={{ width: '80px', textAlign: 'center' }}>Attd</th>
                  <th style={{ textAlign: 'center', width: '160px' }}>
                    Interview Marks <br />
                    <span style={{ fontSize: '0.75rem', fontWeight: '400', color: '#64748b' }}>
                      (Max {settings?.p2R2MaxMarks || 50})
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="empty-table-state">
                      No 2nd-year cadets found.
                    </td>
                  </tr>
                ) : (
                  candidates.map((c) => {
                    const draft = r2Drafts[c._id] || { attended: false, marks: 0 };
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
                              width: '80px',
                              padding: '6px',
                              textAlign: 'center',
                              fontSize: '0.9rem',
                              fontWeight: '700',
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

      {/* ── Tab Content: Rank Setting (Compact Structured Layout) ─ */}
      {activeTab === 'settings' && (
        <section className="tab-pane-card rank-settings-card" style={{ maxWidth: '680px' }}>
          <div className="scoring-toolbar-header" style={{ marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Rank Trial &amp; Evaluation Settings</h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                Configure physical trial activities (1 to 4) and interview max marks.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveSettings} className="settings-form">
            <div className="round-section">
              <div className="dyn-box-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="round-section-title">Physical Test Activities</span>
                  <span className="round-pts-pill ok">
                    Total:{' '}
                    {settingsDraft.p2R1Activities.reduce(
                      (s, a) => s + Number(a.maxScore || 0),
                      0
                    )}{' '}
                    pts
                  </span>
                </div>
                {settingsDraft.p2R1Activities.length < 4 && (
                  <button type="button" onClick={handleAddActivity} className="btn-add-act">
                    + Add Activity
                  </button>
                )}
              </div>

              {settingsDraft.p2R1Activities.map((act, index) => (
                <div key={act.id} className="dyn-act-row" style={{ gap: '10px', marginBottom: '8px' }}>
                  <span className="rank-act-idx">#{index + 1}</span>
                  <input
                    type="text"
                    value={act.name}
                    onChange={(e) => handleActivityChange(index, 'name', e.target.value)}
                    placeholder="Activity Name (e.g. Drill Bearing)"
                    style={{ maxWidth: '380px' }}
                    required
                  />
                  <div className="dyn-act-pts">
                    <input
                      type="number"
                      min="5"
                      max="100"
                      value={act.maxScore}
                      onChange={(e) =>
                        handleActivityChange(index, 'maxScore', Number(e.target.value) || 25)
                      }
                      style={{ width: '72px' }}
                      required
                    />
                    <span>pts</span>
                  </div>
                  {settingsDraft.p2R1Activities.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveActivity(act.id)}
                      className="btn-del-act"
                      title="Remove activity"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            <hr className="settings-divider" style={{ margin: '18px 0' }} />

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '16px',
              }}
            >
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Interview Max Marks</label>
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
                  style={{ width: '120px' }}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={savingBatch}
                className="btn-save-settings"
                style={{ width: 'auto', minWidth: '175px', padding: '9px 20px' }}
              >
                {savingBatch ? 'Saving...' : 'Update Rank Settings'}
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
                Send to Printer (PDF)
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
                  BATTALION ORDER: CADET APPOINTMENTS &amp; RANKS (2ND-YEAR)
                </h4>
                <p style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>
                  Training Cycle: {cycleYear} • Order Date: {formatDateIST(new Date())}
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
                            {c.attendancePercentage == null ? '—' : `${c.attendancePercentage}%`}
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

      {/* Reusable Confirm Save Ranks Modal (SD | SW Summary + Email Option) */}
      {rankConfirmModal && (() => {
        const sdRows = confirmPreviewRows.filter((r) => r.gender === 'SD');
        const swRows = confirmPreviewRows.filter((r) => r.gender === 'SW');
        const renderWingList = (wingLabel, rows) => (
          <div
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              overflow: 'hidden',
              background: '#ffffff',
            }}
          >
            <div
              style={{
                background: '#f1f5f9',
                padding: '7px 12px',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--navy, #1a237e)',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              {wingLabel}
            </div>
            {rows.length === 0 ? (
              <div style={{ padding: '12px', fontSize: '0.82rem', color: '#94a3b8', textAlign: 'center' }}>
                None allotted
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ textAlign: 'left', padding: '6px 10px', color: '#475569', fontWeight: 600 }}>Name</th>
                    <th style={{ textAlign: 'right', padding: '6px 10px', color: '#475569', fontWeight: 600 }}>Rank</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '6px 10px', color: '#0f172a', fontWeight: 500 }}>{r.name}</td>
                      <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>{r.rank}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );

        return (
          <div
            className="modal-overlay"
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: '16px',
            }}
            onClick={() => !promulgating && setRankConfirmModal(null)}
          >
            <div
              style={{
                background: '#ffffff',
                borderRadius: '10px',
                maxWidth: '580px',
                width: '100%',
                boxShadow: '0 20px 35px rgba(15, 23, 42, 0.2)',
                overflow: 'hidden',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--navy, #1a237e)' }}>
                  Save Ranks ({rankConfirmModal === '2nd' ? '2nd Year' : '3rd Year'})
                </h3>
                <button
                  type="button"
                  disabled={promulgating}
                  onClick={() => setRankConfirmModal(null)}
                  style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              <div style={{ padding: '18px 20px', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                {confirmPreviewLoading ? (
                  <p style={{ margin: '0 0 14px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                    Loading rank summary…
                  </p>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '12px',
                      marginBottom: '16px',
                    }}
                  >
                    {renderWingList('SD', sdRows)}
                    {renderWingList('SW', swRows)}
                  </div>
                )}

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.85rem',
                    color: '#1e293b',
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '9px 12px',
                    cursor: 'pointer',
                    marginBottom: '18px',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={notifyPromotedByEmail}
                    onChange={(e) => setNotifyPromotedByEmail(e.target.checked)}
                  />
                  <span>Also notify promoted cadets by email</span>
                </label>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    disabled={promulgating}
                    onClick={() => setRankConfirmModal(null)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#334155',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={promulgating || confirmPreviewLoading}
                    onClick={rankConfirmModal === '2nd' ? executeSaveSecondYearRanks : executeSaveThirdYearRanks}
                    className="btn-promulgate-gazette"
                  >
                    {promulgating ? 'Saving…' : 'Save Ranks'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
