import { useState, useEffect, useCallback } from 'react';
import { eventsApi } from '../services/eventsApi';
import './CampAdminDashboardView.css';

const CAMP_TYPES = [
  { value: 'ANNUAL_TRAINING', label: 'Annual Training (ATC / CATC / Pre-RDC / IGC)' },
  { value: 'CENTRALLY_ORGANISED', label: 'Centrally Organised (TSC / EBSB / RDC / ALC / BLC)' },
  { value: 'ATTACHMENT', label: 'Attachment (Army / IMA / OTA / AFMC)' },
  { value: 'ADVENTURE', label: 'Adventure (Trekking / Paragliding / Mountaineering)' },
  { value: 'INTERNATIONAL', label: 'International (YEP)' },
  { value: 'SOCIAL_SERVICE', label: 'Social Outreach & University Event Duties' },
];

function campTypeBadge(type) {
  const map = {
    ANNUAL_TRAINING: { label: 'ATC / CATC', cls: 'badge-blue' },
    CENTRALLY_ORGANISED: { label: 'National / NIC', cls: 'badge-purple' },
    ATTACHMENT: { label: 'Army Attach.', cls: 'badge-navy' },
    ADVENTURE: { label: 'Adventure', cls: 'badge-gold' },
    INTERNATIONAL: { label: 'YEP', cls: 'badge-green' },
    SOCIAL_SERVICE: { label: 'Social / Drive', cls: 'badge-gray' },
  };
  const b = map[type] || { label: type || 'Camp', cls: 'badge-gray' };
  return <span className={`badge ${b.cls}`}>{b.label}</span>;
}

function examBadge(status) {
  if (status === 'ELIGIBLE') {
    return <span className="badge badge-green">🟢 Eligible (Camp Done)</span>;
  }
  if (status === 'PENDING_CAMP') {
    return <span className="badge badge-red">🔴 Pending Camp (Needs 1)</span>;
  }
  return <span className="badge badge-gray">N/A (Induction)</span>;
}

function wingBadge(wing) {
  return wing === 'SW' ? (
    <span className="badge badge-purple">SW (Girls)</span>
  ) : (
    <span className="badge badge-navy">SD (Boys)</span>
  );
}

function formatDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(d);
  }
}

export default function CampAdminDashboardView({ onBanner = () => {} }) {
  const [activeTab, setActiveTab] = useState('notices'); // 'notices' | 'ledger' | 'claims' | 'honour'
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  // ── Tab 1: Notices State ───────────────────────────────────────────────────
  const [notices, setNotices] = useState([]);
  const [noticeSearch, setNoticeSearch] = useState('');
  const [noticeTypeFilter, setNoticeTypeFilter] = useState('all');
  const [noticeStatusFilter, setNoticeStatusFilter] = useState('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedNoticeForNomination, setSelectedNoticeForNomination] = useState(null);
  const [nominationDecisions, setNominationDecisions] = useState({});
  const [savingNominations, setSavingNominations] = useState(false);
  const [notifyNominatedByEmail, setNotifyNominatedByEmail] = useState(false);

  const EMPTY_NOTICE = {
    title: '',
    campType: 'ANNUAL_TRAINING',
    location: 'Silchar',
    startDate: '',
    endDate: '',
    vacancies: { sd: 4, sw: 2, total: 6 },
    eligibleYears: ['2nd Year', '3rd Year'],
    eligibleCert: 'all',
    applicationDeadline: '',
    status: 'published',
  };
  const [noticeForm, setNoticeForm] = useState(EMPTY_NOTICE);
  const [savingNotice, setSavingNotice] = useState(false);
  const [notifyCampByEmail, setNotifyCampByEmail] = useState(false);
  const [publishMode, setPublishMode] = useState('manual'); // 'manual' | 'fastfill'
  const [rawWhatsAppText, setRawWhatsAppText] = useState('');

  // ── Tab 2: Master Ledger State ─────────────────────────────────────────────
  const [ledger, setLedger] = useState([]);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerYearFilter, setLedgerYearFilter] = useState('all');
  const [ledgerEligibilityFilter, setLedgerEligibilityFilter] = useState('all');
  const [loadingLedger, setLoadingLedger] = useState(false);

  // ── Tab 3: Past Camp Claims & Verification ────────────────────────────────
  const [claims, setClaims] = useState([]);
  const [claimsFilter, setClaimsFilter] = useState('pending'); // 'all' | 'pending' | 'verified' | 'rejected'
  const [loadingClaims, setLoadingClaims] = useState(false);

  // ── Tab 4: Roll of Honour ──────────────────────────────────────────────────
  const [honourRoll, setHonourRoll] = useState([]);
  const [loadingHonour, setLoadingHonour] = useState(false);

  // ── Load Overview & Current Tab Data ───────────────────────────────────────
  const loadOverview = useCallback(async () => {
    try {
      const res = await eventsApi.getOverview();
      setOverview(res.data);
    } catch {
      // non-critical
    }
  }, []);

  const loadNotices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await eventsApi.getNotices({
        status: noticeStatusFilter !== 'all' ? noticeStatusFilter : undefined,
        campType: noticeTypeFilter !== 'all' ? noticeTypeFilter : undefined,
        search: noticeSearch.trim() || undefined,
      });
      setNotices(res.data || []);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [noticeStatusFilter, noticeTypeFilter, noticeSearch]);

  const loadLedger = useCallback(async () => {
    setLoadingLedger(true);
    try {
      const res = await eventsApi.getLedger({
        year: ledgerYearFilter !== 'all' ? ledgerYearFilter : undefined,
        eligibility: ledgerEligibilityFilter !== 'all' ? ledgerEligibilityFilter : undefined,
        search: ledgerSearch.trim() || undefined,
      });
      setLedger(res.data || []);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoadingLedger(false);
    }
  }, [ledgerYearFilter, ledgerEligibilityFilter, ledgerSearch]);

  const loadClaims = useCallback(async () => {
    setLoadingClaims(true);
    try {
      const res = await eventsApi.getClaims(claimsFilter);
      setClaims(res.data || []);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoadingClaims(false);
    }
  }, [claimsFilter]);

  const loadHonourRoll = useCallback(async () => {
    setLoadingHonour(true);
    try {
      const res = await eventsApi.getRollOfHonour();
      setHonourRoll(res.data || []);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoadingHonour(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'notices') loadNotices();
    else if (activeTab === 'ledger') loadLedger();
    else if (activeTab === 'claims') loadClaims();
    else if (activeTab === 'honour') loadHonourRoll();
  }, [activeTab, loadNotices, loadLedger, loadClaims, loadHonourRoll]);

  // ── Fast-Fill from WhatsApp Circular Forward ──────────────────────────────
  const handleAutoExtractWhatsApp = () => {
    if (!rawWhatsAppText.trim()) {
      onBanner('error', 'Please paste the WhatsApp circular message first.');
      return;
    }

    const text = rawWhatsAppText;
    const updates = {};

    // 1. Extract Title
    const titleMatch = text.match(/(?:COMBINED ANNUAL TRAINING CAMP|CATC[-\s]?\w+|ATC[-\s]?\w+|PRE[-\s]?RDC|PRE[-\s]?TSC|EBSB|NIC|ARMY ATTACHMENT|TREKKING|CAMP[-\s]?\w+|ANNUAL TRAINING CAMP)[^\n\r.]*/i);
    if (titleMatch) {
      updates.title = titleMatch[0].trim().toUpperCase();
      if (/EBSB|NIC/i.test(updates.title)) updates.campType = 'CENTRALLY_ORGANISED';
      else if (/ATTACH/i.test(updates.title)) updates.campType = 'ATTACHMENT';
      else if (/TREK|ADVENTURE/i.test(updates.title)) updates.campType = 'ADVENTURE';
      else updates.campType = 'ANNUAL_TRAINING';
    }

    // 2. Extract Location / Venue
    const locMatch = text.match(/(?:at|venue|location|station|held at)[:\s]+([A-Za-z0-9\s,-]+?)(?=\.|\n|date|from|sd|sw|$)/i) ||
                     text.match(/\b(Srikona|Silchar|Masimpur|Tezpur|Guwahati|Jorhat|Dibrugarh|Shillong)\b/i);
    if (locMatch) {
      updates.location = (locMatch[1] || locMatch[0]).trim();
    }

    // 3. Extract Vacancies
    const sdMatch = text.match(/(?:SD|Boys|Senior Division)[:\s\-]*(\d+)/i);
    const swMatch = text.match(/(?:SW|Girls|Senior Wing)[:\s\-]*(\d+)/i);
    const totalMatch = text.match(/(?:Total|Vacancies|Slots)[:\s\-]*(\d+)/i);

    const sdVac = sdMatch ? parseInt(sdMatch[1], 10) : (noticeForm.vacancies?.sd || 0);
    const swVac = swMatch ? parseInt(swMatch[1], 10) : (noticeForm.vacancies?.sw || 0);
    const totalVac = totalMatch ? parseInt(totalMatch[1], 10) : (sdVac + swVac);

    updates.vacancies = { sd: sdVac, sw: swVac, total: totalVac };

    setNoticeForm(prev => ({
      ...prev,
      ...updates,
    }));

    onBanner('success', 'Circular details auto-filled! Please check dates and click Publish.');
  };

  // ── Handlers: Create Camp Notice ───────────────────────────────────────────
  const handleCreateNotice = async (e) => {
    e.preventDefault();
    if (!noticeForm.title || !noticeForm.startDate || !noticeForm.endDate || !noticeForm.applicationDeadline) {
      onBanner('error', 'Please fill in all mandatory camp details (Title, Dates, Deadline).');
      return;
    }

    setSavingNotice(true);
    try {
      const res = await eventsApi.createNotice({
        ...noticeForm,
        notifyByEmail: notifyCampByEmail,
        vacancies: {
          sd: Number(noticeForm.vacancies.sd) || 0,
          sw: Number(noticeForm.vacancies.sw) || 0,
          total: (Number(noticeForm.vacancies.sd) || 0) + (Number(noticeForm.vacancies.sw) || 0),
        },
      });
      onBanner('success', res?.message || `Camp notice "${noticeForm.title}" published to cadets!`);
      setShowCreateModal(false);
      setNotifyCampByEmail(false);
      setNoticeForm(EMPTY_NOTICE);
      loadNotices();
      loadOverview();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSavingNotice(false);
    }
  };

  const handleDeleteNotice = async (id, title) => {
    if (!window.confirm(`Delete camp circular "${title}"?`)) return;
    try {
      await eventsApi.deleteNotice(id);
      onBanner('success', 'Camp circular removed.');
      loadNotices();
      loadOverview();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // ── Handlers: Review Applicants & Nominate ─────────────────────────────────
  const openNominationModal = (notice) => {
    setSelectedNoticeForNomination(notice);
    const initialDecisions = {};
    (notice.applicants || []).forEach((app) => {
      initialDecisions[String(app.cadetId)] = app.status || 'applied';
    });
    setNominationDecisions(initialDecisions);
  };

  const handleSaveNominations = async () => {
    if (!selectedNoticeForNomination) return;
    setSavingNominations(true);
    try {
      const payload = Object.entries(nominationDecisions).map(([cadetId, status]) => ({
        cadetId,
        status,
      }));
      const res = await eventsApi.nominateCadets(
        selectedNoticeForNomination._id,
        payload,
        notifyNominatedByEmail
      );
      const mailInfo = res?.emailNotification;
      const mailSuffix = mailInfo
        ? mailInfo.error
          ? ` (Email error: ${mailInfo.error})`
          : ` • Email sent to ${mailInfo.sent} nominated cadet(s)${mailInfo.skipped ? ` (${mailInfo.skipped} skipped)` : ''}.`
        : '';
      onBanner('success', `Camp nominations recorded.${mailSuffix}`);
      setNotifyNominatedByEmail(false);
      setSelectedNoticeForNomination(null);
      loadNotices();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSavingNominations(false);
    }
  };

  // ── Handlers: Verify Past Camp Claim ───────────────────────────────────────
  const handleVerifyClaim = async (claimId, isApproved) => {
    let reason = '';
    if (!isApproved) {
      reason = window.prompt('Enter reason for rejecting this past camp claim:') || 'Information could not be verified.';
    }
    try {
      await eventsApi.verifyClaim(claimId, {
        status: isApproved ? 'verified' : 'rejected',
        rejectionReason: reason,
      });
      onBanner('success', isApproved ? 'Past camp claim verified! B/C exam eligibility updated.' : 'Claim rejected.');
      loadClaims();
      loadOverview();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // ── CSV Export for Master Ledger ───────────────────────────────────────────
  const exportLedgerCSV = () => {
    if (!ledger || ledger.length === 0) {
      onBanner('error', 'No ledger records available to export.');
      return;
    }

    const headers = ['#', 'Regimental No', 'Cadet Name', 'Rank', 'Year', 'Department', 'Verified Camps Count', 'Camps List', 'Key Achievements', 'B/C Exam Eligibility'];
    const rows = ledger.map((row, i) => [
      i + 1,
      `"${row.regimentalNo}"`,
      `"${row.name}"`,
      `"${row.rank}"`,
      `"${row.year}"`,
      `"${row.department}"`,
      row.campsCount || 0,
      `"${(row.camps || []).join('; ')}"`,
      `"${(row.achievements || []).join('; ')}"`,
      `"${row.examEligibility}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `AUS_NCC_Master_Camp_Ledger_${new Date().getFullYear()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="camp-dashboard">
      {/* ── Camp Demography Card ────────────────────────────────────────────── */}
      <div className="card camp-demography-card">
        <div className="camp-demography-inner">
          <div className="camp-demography-content">
            <h1 className="camp-main-heading">Camp Management</h1>
            <p className="camp-sub-heading">
              Official annual camp circulars, transparent merit-based cadet nominations, past camp service verification, and mandatory B &amp; C Certificate exam eligibility ledger across 3 Assam Bn SD &amp; 62 Assam Bn SW.
            </p>
          </div>
          <div className="camp-demography-actions">
            <button
              type="button"
              className="btn-create-camp-notice"
              onClick={() => setShowCreateModal(true)}
            >
              + Publish Notice
            </button>
          </div>
        </div>
      </div>

      {/* ── Executive Metrics Grid ─────────────────────────────────────────── */}
      <div className="camp-metrics-grid">
        <div className="camp-metric-card">
          <span className="camp-metric-label">Active Vacancies</span>
          <span className="camp-metric-value">{overview ? overview.totalActiveVacancies : '—'}</span>
          <span className="camp-metric-sub">Open slots across published camps</span>
        </div>

        <div className="camp-metric-card">
          <span className="camp-metric-label">Camp Done (Exam Ready)</span>
          <span className="camp-metric-value" style={{ color: '#15803d' }}>
            {overview ? overview.completedCampCadets : '—'}
          </span>
          <span className="camp-metric-sub">Cadets fulfilled B/C exam camp rule</span>
        </div>

        <div className="camp-metric-card">
          <span className="camp-metric-label">Pending Camps</span>
          <span className="camp-metric-value" style={{ color: '#b91c1c' }}>
            {overview ? overview.pendingCampCadets : '—'}
          </span>
          <span className="camp-metric-sub">Active cadets needing mandatory camp</span>
        </div>

        <div className="camp-metric-card">
          <span className="camp-metric-label">Pending Past Claims</span>
          <span className="camp-metric-value" style={{ color: '#b45309' }}>
            {overview ? overview.pendingClaimsCount : '—'}
          </span>
          <span className="camp-metric-sub">Pre-portal self-declarations to verify</span>
        </div>
      </div>

      {/* ── Navigation Tabs ─────────────────────────────────────────────────── */}
      <div className="camp-tabs-nav">
        <button
          className={`camp-tab-btn${activeTab === 'notices' ? ' active' : ''}`}
          onClick={() => setActiveTab('notices')}
        >
          📢 Camp Notices &amp; Vacancies
          <span className="camp-tab-count">{notices.length}</span>
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'ledger' ? ' active' : ''}`}
          onClick={() => setActiveTab('ledger')}
        >
          📋 Master Unit Camp Ledger
          <span className="camp-tab-count">{ledger.length}</span>
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'claims' ? ' active' : ''}`}
          onClick={() => setActiveTab('claims')}
        >
          ⏳ Pre-Portal Claims Verification
          {overview?.pendingClaimsCount > 0 && (
            <span className="badge badge-gold" style={{ marginLeft: 4, padding: '2px 6px' }}>
              {overview.pendingClaimsCount} Pending
            </span>
          )}
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'honour' ? ' active' : ''}`}
          onClick={() => setActiveTab('honour')}
        >
          🏆 Roll of Honour (Medals)
          <span className="camp-tab-count">{honourRoll.length}</span>
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: CAMP NOTICES & SELECTION BOARD                                */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'notices' && (
        <div>
          <div className="camp-toolbar">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <input
                type="text"
                className="camp-search-input"
                placeholder="🔍 Search camps by title or location…"
                value={noticeSearch}
                onChange={(e) => setNoticeSearch(e.target.value)}
              />

              <select
                className="camp-select-filter"
                value={noticeTypeFilter}
                onChange={(e) => setNoticeTypeFilter(e.target.value)}
              >
                <option value="all">All Camp Categories</option>
                {CAMP_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>

              <select
                className="camp-select-filter"
                value={noticeStatusFilter}
                onChange={(e) => setNoticeStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="published">🟢 Open / Published</option>
                <option value="selection_closed">🔒 Selection Closed</option>
                <option value="completed">✅ Completed</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              Loading camp notices…
            </div>
          ) : notices.length === 0 ? (
            <div className="camp-empty-state">
              <div className="camp-empty-icon">📢</div>
              <div className="camp-empty-text">No camp circulars found</div>
              <div className="camp-empty-sub">
                Publish a new camp circular to broadcast vacancies to AUS-NCC cadets.
              </div>
            </div>
          ) : (
            <div className="camp-cards-list">
              {notices.map((n) => {
                const totalApplicants = (n.applicants || []).length;
                const nominatedCount = (n.applicants || []).filter((a) => a.status === 'nominated').length;

                return (
                  <div key={n._id} className="camp-notice-card">
                    <div className="camp-card-top">
                      {campTypeBadge(n.campType)}
                      <span className={`badge ${n.status === 'published' ? 'badge-green' : 'badge-gray'}`}>
                        {n.status === 'published' ? '🟢 Open for Application' : n.status}
                      </span>
                    </div>

                    <h3 className="camp-card-title">{n.title}</h3>

                    <div className="camp-card-meta">
                      <div className="camp-meta-row">
                        <span>📍</span>
                        <strong>{n.location}</strong>
                      </div>
                      <div className="camp-meta-row">
                        <span>📅</span>
                        <span>{formatDate(n.startDate)} – {formatDate(n.endDate)} ({n.durationDays} Days)</span>
                      </div>
                      <div className="camp-meta-row">
                        <span>🎯</span>
                        <div className="camp-vacancies-badge-wrap">
                          <span className="camp-vacancy-chip">SD: {n.vacancies?.sd || 0}</span>
                          <span className="camp-vacancy-chip" style={{ background: '#fce7f3', color: '#9d174d' }}>
                            SW: {n.vacancies?.sw || 0}
                          </span>
                          <span className="camp-vacancy-chip" style={{ background: '#f1f5f9', color: '#334155' }}>
                            Total: {n.vacancies?.total || 0}
                          </span>
                        </div>
                      </div>
                      <div className="camp-meta-row" style={{ fontSize: '0.78rem', color: '#b45309' }}>
                        <span>⏳</span>
                        <span>Apply by: <strong>{formatDate(n.applicationDeadline)}</strong></span>
                      </div>
                    </div>

                    <div className="camp-card-actions">
                      <button
                        className="btn-primary"
                        style={{ fontSize: '0.8rem', padding: '6px 14px' }}
                        onClick={() => openNominationModal(n)}
                      >
                        👥 Review Applicant Poll ({totalApplicants} Applied) • Nominated: {nominatedCount}
                      </button>

                      <button
                        className="btn-danger"
                        style={{ marginLeft: 'auto', fontSize: '0.78rem' }}
                        onClick={() => handleDeleteNotice(n._id, n.title)}
                      >
                        🗑 Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: MASTER UNIT CAMP LEDGER                                      */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'ledger' && (
        <div>
          <div className="camp-toolbar">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <input
                type="text"
                className="camp-search-input"
                placeholder="🔍 Search cadet by name, regimental no, dept…"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
              />

              <select
                className="camp-select-filter"
                value={ledgerYearFilter}
                onChange={(e) => setLedgerYearFilter(e.target.value)}
              >
                <option value="all">All Eligible Cadets (2nd &amp; 3rd Year)</option>
                <option value="2nd Year">2nd Year (B-Cert Aspirants)</option>
                <option value="3rd Year">3rd Year (C-Cert Aspirants)</option>
              </select>

              <select
                className="camp-select-filter"
                value={ledgerEligibilityFilter}
                onChange={(e) => setLedgerEligibilityFilter(e.target.value)}
              >
                <option value="all">All Exam Eligibility</option>
                <option value="ELIGIBLE">🟢 Eligible (Camp Done)</option>
                <option value="PENDING_CAMP">🔴 Pending Camp (Needs 1)</option>
              </select>
            </div>

            <button className="btn-secondary" onClick={exportLedgerCSV}>
              📥 Export Ledger CSV
            </button>
          </div>

          {loadingLedger ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              Loading unit camp ledger…
            </div>
          ) : ledger.length === 0 ? (
            <div className="camp-empty-state">
              <div className="camp-empty-icon">📋</div>
              <div className="camp-empty-text">No cadet records found</div>
              <div className="camp-empty-sub">Adjust your filter criteria to inspect active cadets.</div>
            </div>
          ) : (
            <div className="camp-table-wrapper">
              <table className="camp-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Regimental No.</th>
                    <th>Cadet Name</th>
                    <th>Rank</th>
                    <th>Year</th>
                    <th>Department</th>
                    <th>Camps Completed</th>
                    <th>Key Achievements</th>
                    <th>B / C Exam Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((c, idx) => (
                    <tr key={c._id}>
                      <td style={{ color: '#94a3b8' }}>{idx + 1}</td>
                      <td>
                        <strong style={{ color: 'var(--navy, #1a237e)' }}>{c.regimentalNo}</strong>
                      </td>
                      <td style={{ fontWeight: 600 }}>{c.name}</td>
                      <td><span className="badge badge-navy">{c.rank || 'Cadet'}</span></td>
                      <td>
                        <span className="badge badge-gray">{c.year} Year</span>
                      </td>
                      <td>{c.department || 'General'}</td>
                      <td>
                        {c.campsCount === 0 ? (
                          <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>— None yet</span>
                        ) : c.campsCount === 1 ? (
                          <span className="badge badge-blue">{c.camps[0]}</span>
                        ) : (
                          <details style={{ cursor: 'pointer', fontSize: '0.78rem' }}>
                            <summary style={{ listStyle: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span className="badge badge-blue">{c.camps[0]}</span>
                              <span className="badge badge-navy" style={{ fontSize: '0.68rem', padding: '2px 5px' }}>
                                +{c.camps.length - 1} more ▾
                              </span>
                            </summary>
                            <div style={{
                              marginTop: 6,
                              padding: '6px 8px',
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: 4,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 3,
                              fontSize: '0.74rem',
                              color: '#334155',
                              maxWidth: 240,
                            }}>
                              {c.camps.map((camp, ci) => (
                                <div key={ci} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <span>•</span>
                                  <strong>{camp}</strong>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                      </td>
                      <td>
                        {c.achievements && c.achievements.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                            {c.achievements.map((ach, ai) => (
                              <span key={ai} className="badge badge-gold" style={{ fontSize: '0.7rem' }}>
                                🏆 {ach}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>—</span>
                        )}
                      </td>
                      <td>{examBadge(c.examEligibility)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: PAST CAMP CLAIMS VERIFICATION (MID-TENURE TRANSITION)         */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'claims' && (
        <div>
          <div className="camp-toolbar">
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <select
                className="camp-select-filter"
                value={claimsFilter}
                onChange={(e) => setClaimsFilter(e.target.value)}
              >
                <option value="pending">⏳ Pending Review Only</option>
                <option value="all">All Claims (Past &amp; Reviewed)</option>
                <option value="verified">✅ Verified Claims</option>
                <option value="rejected">❌ Rejected Claims</option>
              </select>
              <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                Existing 2nd &amp; 3rd year cadets who attended camps prior to portal launch can self-declare here for officer verification.
              </span>
            </div>
          </div>

          {loadingClaims ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              Loading past camp claims…
            </div>
          ) : claims.length === 0 ? (
            <div className="camp-empty-state">
              <div className="camp-empty-icon">✅</div>
              <div className="camp-empty-text">No pending claims found</div>
              <div className="camp-empty-sub">All self-declared past camps have been reviewed.</div>
            </div>
          ) : (
            <div className="camp-table-wrapper">
              <table className="camp-table">
                <thead>
                  <tr>
                    <th>Regimental No.</th>
                    <th>Cadet Name</th>
                    <th>Camp Name &amp; Duration</th>
                    <th>Location</th>
                    <th>Achievements / Medals</th>
                    <th>Cadet Experience</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.map((claim) => (
                    <tr key={claim._id}>
                      <td><strong>{claim.regimentalNo}</strong></td>
                      <td>{claim.name}</td>
                      <td>
                        <strong>{claim.campName}</strong>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          📅 {claim.datesRange || `Year ${claim.yearAttended}`}
                        </div>
                      </td>
                      <td>{claim.location || 'Silchar'}</td>
                      <td>
                        {claim.achievements ? (
                          <span className="badge badge-gold">🏆 {claim.achievements}</span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>— None</span>
                        )}
                      </td>
                      <td style={{ maxWidth: 260, fontSize: '0.8rem', color: '#475569' }}>
                        {claim.experience ? (
                          <span>{claim.experience}</span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>— None recorded</span>
                        )}
                      </td>
                      <td>
                        {claim.verificationStatus === 'verified' && <span className="badge badge-green">✓ Verified</span>}
                        {claim.verificationStatus === 'pending' && <span className="badge badge-gold">⏳ Pending</span>}
                        {claim.verificationStatus === 'rejected' && <span className="badge badge-red">✕ Rejected</span>}
                      </td>
                      <td>
                        {claim.verificationStatus === 'pending' ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="btn-primary"
                              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                              onClick={() => handleVerifyClaim(claim._id, true)}
                            >
                              ✓ Approve
                            </button>
                            <button
                              className="btn-danger"
                              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                              onClick={() => handleVerifyClaim(claim._id, false)}
                            >
                              ✕ Reject
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Processed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: ROLL OF HONOUR (MEDALS & PRIDE)                               */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'honour' && (
        <div>
          <div style={{ marginBottom: 16 }}>
            <p style={{ color: '#64748b', fontSize: '0.88rem', margin: 0 }}>
              Permanent digital hall of fame recognizing medals, trophies, and camp senior appointments earned by AUS-NCC cadets.
            </p>
          </div>

          {loadingHonour ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              Loading Roll of Honour…
            </div>
          ) : honourRoll.length === 0 ? (
            <div className="camp-empty-state">
              <div className="camp-empty-icon">🏆</div>
              <div className="camp-empty-text">No achievements recorded yet</div>
              <div className="camp-empty-sub">
                Achievements and medals won by cadets in camps will automatically appear here once verified.
              </div>
            </div>
          ) : (
            <div className="camp-table-wrapper">
              <table className="camp-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Cadet Name</th>
                    <th>Regimental No.</th>
                    <th>Wing</th>
                    <th>Camp Attended</th>
                    <th>Award / Honor Earned</th>
                    <th>Official Certificate</th>
                  </tr>
                </thead>
                <tbody>
                  {honourRoll.map((r, i) => (
                    <tr key={i}>
                      <td><span className="badge badge-navy">{r.yearAttended}</span></td>
                      <td><strong>{r.name}</strong></td>
                      <td>{r.regimentalNo}</td>
                      <td>{wingBadge(r.wing)}</td>
                      <td>{r.campName}</td>
                      <td>
                        <span className="badge badge-gold" style={{ fontSize: '0.8rem', padding: '4px 8px' }}>
                          🎖️ {r.achievements}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {r.certificateNo || 'Verified by HQ'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: PUBLISH CAMP NOTICE                                         */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowCreateModal(false)}>
          <div className="modal-box modal-lg">
            <div className="modal-header">
              <h3 className="modal-title">Publish Official Camp Circular</h3>
              <button className="modal-close-btn" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>

            <form onSubmit={handleCreateNotice}>
              <div className="modal-body">
                {/* ── Mode Switcher: Manual vs WhatsApp Fast-Fill ── */}
                <div style={{
                  display: 'flex',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  overflow: 'hidden',
                  marginBottom: 18,
                }}>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: '9px 14px',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      border: 'none',
                      background: publishMode === 'manual' ? 'var(--navy, #1a237e)' : '#f8fafc',
                      color: publishMode === 'manual' ? '#ffffff' : '#475569',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                    onClick={() => setPublishMode('manual')}
                  >
                    Option 1: Standard Manual Entry
                  </button>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: '9px 14px',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      border: 'none',
                      borderLeft: '1px solid #cbd5e1',
                      background: publishMode === 'fastfill' ? 'var(--navy, #1a237e)' : '#f8fafc',
                      color: publishMode === 'fastfill' ? '#ffffff' : '#475569',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                    onClick={() => setPublishMode('fastfill')}
                  >
                    Option 2: Fast-Fill from WhatsApp Forward
                  </button>
                </div>

                {/* ── WhatsApp Fast-Fill Card (Shown only in Fast-Fill Mode) ── */}
                {publishMode === 'fastfill' && (
                  <div style={{
                    background: '#f0fdf4',
                    border: '1px solid #86efac',
                    padding: '14px 16px',
                    borderRadius: 8,
                    marginBottom: 18,
                  }}>
                    <div style={{ marginBottom: 8 }}>
                      <strong style={{ fontSize: '0.88rem', color: '#166534' }}>
                        Paste forwarded whatsapp circular notice
                      </strong>
                      <p style={{ margin: '2px 0 8px', fontSize: '0.76rem', color: '#15803d' }}>
                        Paste the circular forwarded by Training JCO / CTO on WhatsApp. The system will auto-detect title, venue, dates, and vacancies.
                      </p>
                    </div>
                    <textarea
                      rows="3"
                      className="form-textarea"
                      style={{
                        fontSize: '0.82rem',
                        background: '#ffffff',
                        marginBottom: 12,
                        border: '2px solid #25D366',
                        borderRadius: 6,
                        outline: 'none',
                        width: '100%',
                      }}
                      placeholder="e.g. COMBINED ANNUAL TRAINING CAMP (CATC-II) 2026. Dates: 15-12-2026 to 24-12-2026 at Srikona Silchar. Vacancies: SD 4, SW 2. Apply before 28-11-2026…"
                      value={rawWhatsAppText}
                      onChange={(e) => setRawWhatsAppText(e.target.value)}
                    />
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{
                          padding: '9px 24px',
                          fontSize: '0.84rem',
                          background: '#25D366',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: 6,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        onClick={handleAutoExtractWhatsApp}
                      >
                        Parse &amp; Auto-Populate the form fields
                      </button>
                    </div>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Camp Title / Official Designation *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Combined Annual Training Camp (CATC-II) 2026"
                    value={noticeForm.title}
                    onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Camp Category *</label>
                    <select
                      className="form-select"
                      value={noticeForm.campType}
                      onChange={(e) => setNoticeForm({ ...noticeForm, campType: e.target.value })}
                    >
                      {CAMP_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Camp Location / Venue *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Srikona Military Station / Silchar"
                      value={noticeForm.location}
                      onChange={(e) => setNoticeForm({ ...noticeForm, location: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Camp Start Date *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={noticeForm.startDate}
                      onChange={(e) => setNoticeForm({ ...noticeForm, startDate: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Camp End Date *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={noticeForm.endDate}
                      onChange={(e) => setNoticeForm({ ...noticeForm, endDate: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Application Deadline *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={noticeForm.applicationDeadline}
                      onChange={(e) => setNoticeForm({ ...noticeForm, applicationDeadline: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">SD Vacancies (Boys)</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={noticeForm.vacancies.sd}
                      onChange={(e) => setNoticeForm({
                        ...noticeForm,
                        vacancies: { ...noticeForm.vacancies, sd: e.target.value },
                      })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">SW Vacancies (Girls)</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={noticeForm.vacancies.sw}
                      onChange={(e) => setNoticeForm({
                        ...noticeForm,
                        vacancies: { ...noticeForm.vacancies, sw: e.target.value },
                      })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Eligible Certificate</label>
                    <select
                      className="form-select"
                      value={noticeForm.eligibleCert}
                      onChange={(e) => setNoticeForm({ ...noticeForm, eligibleCert: e.target.value })}
                    >
                      <option value="all">Both B &amp; C Certificate</option>
                      <option value="B">B-Certificate Only (2nd Year)</option>
                      <option value="C">C-Certificate Only (3rd Year)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="modal-footer" style={{ flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.84rem',
                    color: '#1e293b',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={notifyCampByEmail}
                    onChange={(e) => setNotifyCampByEmail(e.target.checked)}
                  />
                  <span>Also notify eligible cadets by email (BCC)</span>
                </label>
                <button type="submit" className="btn-primary" disabled={savingNotice} style={{ minWidth: 220, justifyContent: 'center' }}>
                  {savingNotice ? 'Publishing…' : 'Publish Circular to Cadets'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: REVIEW APPLICANTS & NOMINATE                                */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {selectedNoticeForNomination && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setSelectedNoticeForNomination(null)}>
          <div className="modal-box modal-lg">
            <div className="modal-header">
              <div>
                <h3 className="modal-title">👥 Nomination Board: {selectedNoticeForNomination.title}</h3>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
                  Vacancies: <strong>SD {selectedNoticeForNomination.vacancies?.sd || 0}</strong> • <strong>SW {selectedNoticeForNomination.vacancies?.sw || 0}</strong> (Total: {selectedNoticeForNomination.vacancies?.total || 0})
                </div>
              </div>
              <button className="modal-close-btn" onClick={() => setSelectedNoticeForNomination(null)}>✕</button>
            </div>

            <div className="modal-body" style={{ maxHeight: '65vh', overflowY: 'auto' }}>
              {(selectedNoticeForNomination.applicants || []).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                  No cadets have applied for this camp yet.
                </div>
              ) : (
                <table className="camp-table">
                  <thead>
                    <tr>
                      <th>Cadet</th>
                      <th>Wing</th>
                      <th>Year</th>
                      <th>Drill Attendance %</th>
                      <th>Past Camp Status</th>
                      <th>Special Skills</th>
                      <th>Nomination Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedNoticeForNomination.applicants || []).map((app) => {
                      const curStatus = nominationDecisions[String(app.cadetId)] || 'applied';
                      return (
                        <tr key={app.cadetId}>
                          <td>
                            <strong>{app.name}</strong>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{app.regimentalNo}</div>
                          </td>
                          <td>{wingBadge(app.wing)}</td>
                          <td>{app.year} Year</td>
                          <td>
                            <strong style={{ color: app.attendancePercent >= 75 ? '#15803d' : '#b91c1c' }}>
                              {app.attendancePercent}%
                            </strong>
                          </td>
                          <td>
                            {app.hasAttendedPastCamp ? (
                              <span className="badge badge-green">Has Past Camp</span>
                            ) : (
                              <span className="badge badge-gold">⚠️ Needs Camp for Exam</span>
                            )}
                          </td>
                          <td style={{ fontSize: '0.75rem', maxWidth: 160 }}>
                            {app.specialSkills || 'General Participant'}
                          </td>
                          <td>
                            <select
                              className="camp-select-filter"
                              style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                              value={curStatus}
                              onChange={(e) => setNominationDecisions({
                                ...nominationDecisions,
                                [String(app.cadetId)]: e.target.value,
                              })}
                            >
                              <option value="applied">Applied (Under Review)</option>
                              <option value="nominated">🎖️ Nominated (Approved)</option>
                              <option value="standby">📋 Standby (Reserve)</option>
                              <option value="rejected">✕ Rejected</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="modal-footer" style={{ flexWrap: 'wrap', gap: 10 }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.84rem',
                  color: '#1e293b',
                  marginRight: 'auto',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={notifyNominatedByEmail}
                  onChange={(e) => setNotifyNominatedByEmail(e.target.checked)}
                />
                <span>Notify nominated cadets by email (BCC)</span>
              </label>
              <button type="button" className="btn-secondary" onClick={() => setSelectedNoticeForNomination(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={savingNominations}
                onClick={handleSaveNominations}
              >
                {savingNominations ? 'Saving…' : '💾 Save Nomination Decisions'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

