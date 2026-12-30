import { useState, useEffect, useCallback, useMemo } from 'react';
import { eventsApi } from '../services/eventsApi';
import { useAuth } from '../../../shared/auth/AuthContext';
import Pagination from '../../../components/Pagination/Pagination';
import WingFilter from '../../../components/WingFilter/WingFilter';
import { formatDateIST, formatDateTimeIST } from '../../../shared/utils/dateTime';
import './CampAdminDashboardView.css';

const PAGE_SIZE = 10;

const CAMP_TYPES = [
  { value: 'ANNUAL_TRAINING', label: 'Annual Training' },
  { value: 'CENTRALLY_ORGANISED', label: 'Centrally Organised' },
  { value: 'ATTACHMENT', label: 'Army Attachment' },
  { value: 'ADVENTURE', label: 'Adventure' },
  { value: 'INTERNATIONAL', label: 'International' },
  { value: 'SOCIAL_SERVICE', label: 'Social Service' },
];

const NOTICE_STATUS_LABELS = {
  draft: 'Draft',
  published: 'Published',
  selection_closed: 'Selection Closed',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

function getCampTypeLabel(value) {
  return CAMP_TYPES.find((t) => t.value === value)?.label || 'Camp';
}

function formatYearLabel(year) {
  const n = Number(year);
  if (n === 1) return '1st Year';
  if (n === 2) return '2nd Year';
  if (n === 3) return '3rd Year';
  return year ? `${year}` : '—';
}

function toLocalDateTimeInput(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDateInput(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDdMmYyyyToIso(raw) {
  const m = String(raw || '').match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (!m) return '';
  let [, dd, mm, yyyy] = m;
  if (yyyy.length === 2) yyyy = `20${yyyy}`;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDate(d) {
  return formatDateIST(d, '—');
}

function EditIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
    </svg>
  );
}

const iconBtnStyle = {
  background: 'transparent',
  border: 'none',
  padding: '6px',
  borderRadius: '6px',
  cursor: 'pointer',
  color: '#64748b',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const flatTableWrapStyle = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  overflow: 'hidden',
};

const flatToolbarStyle = {
  padding: '14px 16px',
  borderBottom: '1px solid #e2e8f0',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '10px',
};

const EMPTY_NOTICE = {
  title: '',
  campType: 'ANNUAL_TRAINING',
  location: 'Silchar',
  startDate: '',
  endDate: '',
  vacancies: { sd: 4, sw: 2 },
  eligibleYears: ['2nd Year', '3rd Year'],
  eligibleCert: 'all',
  instructions: '',
  status: 'published',
};

export default function CampAdminDashboardView({ onBanner = () => {} }) {
  const { user, activeUnit } = useAuth();
  const is62AB = (activeUnit || user?.unit || '3AB') === '62AB';
  const [activeTab, setActiveTab] = useState('notices'); // 'notices' | 'records' | 'claims' | 'honour'
  const [overview, setOverview] = useState(null);

  // ── Tab 1: Camp Notices & Full-Page Check Votes Panel ──────────────────────
  const [notices, setNotices] = useState([]);
  const [loadingNotices, setLoadingNotices] = useState(true);
  const [noticeSearch, setNoticeSearch] = useState('');
  const [noticeTypeFilter, setNoticeTypeFilter] = useState('all');
  const [noticeStatusFilter, setNoticeStatusFilter] = useState('all');
  const [noticePage, setNoticePage] = useState(1);

  // Selected notice for full-page Check Votes panel
  const [activeNoticeId, setActiveNoticeId] = useState(null);
  const [activeNotice, setActiveNotice] = useState(null);
  const [loadingActiveNotice, setLoadingActiveNotice] = useState(false);
  const [voteDeadlineInput, setVoteDeadlineInput] = useState('');
  const [notifyVotingEmail, setNotifyVotingEmail] = useState(false);
  const [updatingVoting, setUpdatingVoting] = useState(false);

  const [voteWingFilter, setVoteWingFilter] = useState('ALL');
  const [voteYearFilter, setVoteYearFilter] = useState('all');
  const [voteSearch, setVoteSearch] = useState('');
  const [votePage, setVotePage] = useState(1);
  const [nominationDecisions, setNominationDecisions] = useState({});
  const [savingNominations, setSavingNominations] = useState(false);
  const [notifyNominatedByEmail, setNotifyNominatedByEmail] = useState(false);

  // Create / Edit Notice Modal
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [editingNoticeId, setEditingNoticeId] = useState(null);
  const [noticeForm, setNoticeForm] = useState(EMPTY_NOTICE);
  const [savingNotice, setSavingNotice] = useState(false);
  const [notifyCampByEmail, setNotifyCampByEmail] = useState(false);
  const [showPasteBar, setShowPasteBar] = useState(false);
  const [rawCircularText, setRawCircularText] = useState('');

  // Delete Notice Modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingNotice, setDeletingNotice] = useState(false);

  // ── Tab 2: Camp Records ────────────────────────────────────────────────────
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordSearch, setRecordSearch] = useState('');
  const [recordYearFilter, setRecordYearFilter] = useState('all');
  const [recordEligibilityFilter, setRecordEligibilityFilter] = useState('all');
  const [recordPage, setRecordPage] = useState(1);
  const [expandedRecordIds, setExpandedRecordIds] = useState(() => new Set());

  // ── Tab 3: Camp Claims ─────────────────────────────────────────────────────
  const [claims, setClaims] = useState([]);
  const [loadingClaims, setLoadingClaims] = useState(false);
  const [claimsFilter, setClaimsFilter] = useState('pending');
  const [claimsPage, setClaimsPage] = useState(1);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingClaimId, setProcessingClaimId] = useState(null);

  // ── Tab 4: Roll of Honour ──────────────────────────────────────────────────
  const [honourRoll, setHonourRoll] = useState([]);
  const [loadingHonour, setLoadingHonour] = useState(false);
  const [honourSearch, setHonourSearch] = useState('');
  const [honourYearFilter, setHonourYearFilter] = useState('all');
  const [honourTypeFilter, setHonourTypeFilter] = useState('all');
  const [honourPage, setHonourPage] = useState(1);

  // ── Data Loaders ───────────────────────────────────────────────────────────
  const loadOverview = useCallback(async () => {
    try {
      const res = await eventsApi.getOverview();
      setOverview(res.data || null);
    } catch {
      // non-critical
    }
  }, []);

  const loadNotices = useCallback(async () => {
    setLoadingNotices(true);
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
      setLoadingNotices(false);
    }
  }, [noticeStatusFilter, noticeTypeFilter, noticeSearch, onBanner]);

  const hydrateNoticeForVotes = useCallback((notice) => {
    setActiveNotice(notice);
    setVoteDeadlineInput(toLocalDateTimeInput(notice?.votingDeadline));
    const decisions = {};
    (notice?.applicants || []).forEach((app) => {
      decisions[String(app.cadetId)] = app.status || 'applied';
    });
    setNominationDecisions(decisions);
  }, []);

  const loadActiveNotice = useCallback(async (id) => {
    if (!id) return;
    setLoadingActiveNotice(true);
    try {
      const res = await eventsApi.getNoticeById(id);
      if (res?.data) hydrateNoticeForVotes(res.data);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoadingActiveNotice(false);
    }
  }, [hydrateNoticeForVotes, onBanner]);

  const loadRecords = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const res = await eventsApi.getLedger({
        year: recordYearFilter !== 'all' ? recordYearFilter : undefined,
        eligibility: recordEligibilityFilter !== 'all' ? recordEligibilityFilter : undefined,
        search: recordSearch.trim() || undefined,
      });
      setRecords(res.data || []);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoadingRecords(false);
    }
  }, [recordYearFilter, recordEligibilityFilter, recordSearch, onBanner]);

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
  }, [claimsFilter, onBanner]);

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
  }, [onBanner]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'notices') loadNotices();
    else if (activeTab === 'records') loadRecords();
    else if (activeTab === 'claims') loadClaims();
    else if (activeTab === 'honour') loadHonourRoll();
  }, [activeTab, loadNotices, loadRecords, loadClaims, loadHonourRoll]);

  useEffect(() => { setNoticePage(1); }, [noticeSearch, noticeTypeFilter, noticeStatusFilter]);
  useEffect(() => { setVotePage(1); }, [voteWingFilter, voteYearFilter, voteSearch, activeNoticeId]);
  useEffect(() => { setRecordPage(1); }, [recordSearch, recordYearFilter, recordEligibilityFilter]);
  useEffect(() => { setClaimsPage(1); }, [claimsFilter]);
  useEffect(() => { setHonourPage(1); }, [honourSearch, honourYearFilter, honourTypeFilter]);

  // ── Circular Text Auto-Fill Parser ─────────────────────────────────────────
  const handleAutoFillCircular = () => {
    if (!rawCircularText.trim()) {
      onBanner('error', 'Paste circular text first.');
      return;
    }

    const text = rawCircularText;
    const updates = {};

    const titleMatch = text.match(/(?:COMBINED ANNUAL TRAINING CAMP|CATC[-\s]?\w+|ATC[-\s]?\w+|PRE[-\s]?RDC|PRE[-\s]?TSC|EBSB|NIC|ALC|BLC|RDC|TSC|IMA|OTA|YEP|ARMY ATTACHMENT|TREKKING|PARA|ANNUAL TRAINING CAMP)[^\n\r.]*/i);
    if (titleMatch) {
      updates.title = titleMatch[0].trim();
      if (/EBSB|NIC|RDC|TSC|ALC|BLC/i.test(updates.title)) updates.campType = 'CENTRALLY_ORGANISED';
      else if (/ATTACH|IMA|OTA/i.test(updates.title)) updates.campType = 'ATTACHMENT';
      else if (/TREK|ADVENTURE|PARA|MOUNT/i.test(updates.title)) updates.campType = 'ADVENTURE';
      else if (/YEP|INTERNATIONAL/i.test(updates.title)) updates.campType = 'INTERNATIONAL';
      else updates.campType = 'ANNUAL_TRAINING';
    }

    const locMatch = text.match(/(?:at|venue|location|station|held at)[:\s]+([A-Za-z0-9\s,-]+?)(?=\.|\n|date|from|sd|sw|$)/i)
      || text.match(/\b(Srikona|Silchar|Masimpur|Tezpur|Guwahati|Jorhat|Dibrugarh|Shillong|Dehradun|New Delhi)\b/i);
    if (locMatch) {
      updates.location = (locMatch[1] || locMatch[0]).trim();
    }

    const dateTokens = text.match(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g) || [];
    if (dateTokens[0]) {
      const startIso = parseDdMmYyyyToIso(dateTokens[0]);
      if (startIso) updates.startDate = startIso;
    }
    if (dateTokens[1]) {
      const endIso = parseDdMmYyyyToIso(dateTokens[1]);
      if (endIso) updates.endDate = endIso;
    }

    if (is62AB) {
      const swMatch = text.match(/(?:SW|Girls|Senior Wing|Vacanc(?:y|ies)|Slots?)[:\s-]*(\d+)/i);
      updates.vacancies = {
        sd: 0,
        sw: swMatch ? parseInt(swMatch[1], 10) : (Number(noticeForm.vacancies?.sw) || 0),
      };
    } else {
      const sdMatch = text.match(/(?:SD|Boys|Senior Division)[:\s-]*(\d+)/i);
      const swMatch = text.match(/(?:SW|Girls|Senior Wing)[:\s-]*(\d+)/i);
      updates.vacancies = {
        sd: sdMatch ? parseInt(sdMatch[1], 10) : (Number(noticeForm.vacancies?.sd) || 0),
        sw: swMatch ? parseInt(swMatch[1], 10) : (Number(noticeForm.vacancies?.sw) || 0),
      };
    }

    setNoticeForm((prev) => ({ ...prev, ...updates }));
    onBanner('success', 'Fields filled from circular text — review before saving.');
  };

  // ── Create / Edit / Delete Camp Notice ─────────────────────────────────────
  const openCreateModal = () => {
    setEditingNoticeId(null);
    setNoticeForm({
      ...EMPTY_NOTICE,
      vacancies: is62AB ? { sd: 0, sw: 6 } : { sd: 4, sw: 2 },
    });
    setNotifyCampByEmail(false);
    setShowPasteBar(false);
    setRawCircularText('');
    setNoticeModalOpen(true);
  };

  const openEditModal = (notice) => {
    const existingSd = Number(notice.vacancies?.sd) || 0;
    const existingSw = Number(notice.vacancies?.sw) || 0;
    const existingTotal = Number(notice.vacancies?.total) || (existingSd + existingSw);
    setEditingNoticeId(notice._id);
    setNoticeForm({
      title: notice.title || '',
      campType: notice.campType || 'ANNUAL_TRAINING',
      location: notice.location || 'Silchar',
      startDate: toDateInput(notice.startDate),
      endDate: toDateInput(notice.endDate),
      vacancies: is62AB
        ? { sd: 0, sw: existingTotal }
        : { sd: existingSd, sw: existingSw },
      eligibleYears: notice.eligibleYears || ['2nd Year', '3rd Year'],
      eligibleCert: notice.eligibleCert || 'all',
      instructions: notice.instructions || '',
      status: notice.status || 'published',
    });
    setShowPasteBar(false);
    setRawCircularText('');
    setNoticeModalOpen(true);
  };

  const handleSaveNotice = async (e) => {
    e.preventDefault();
    if (!noticeForm.title.trim() || !noticeForm.startDate || !noticeForm.endDate) {
      onBanner('error', 'Please fill in Camp Title, Start Date, and End Date.');
      return;
    }

    const sd = is62AB ? 0 : Math.max(0, Number(noticeForm.vacancies.sd) || 0);
    const sw = Math.max(0, Number(noticeForm.vacancies.sw) || 0);
    const payload = {
      ...noticeForm,
      title: noticeForm.title.trim(),
      location: noticeForm.location.trim() || 'Silchar',
      vacancies: { sd, sw, total: is62AB ? sw : sd + sw },
    };

    setSavingNotice(true);
    try {
      if (editingNoticeId) {
        const res = await eventsApi.updateNotice(editingNoticeId, payload);
        onBanner('success', res?.message || 'Camp notice updated.');
      } else {
        const res = await eventsApi.createNotice({
          ...payload,
          notifyByEmail: notifyCampByEmail,
        });
        onBanner('success', res?.message || 'Camp notice published.');
      }
      setNoticeModalOpen(false);
      setEditingNoticeId(null);
      setNotifyCampByEmail(false);
      loadNotices();
      loadOverview();
      if (activeNoticeId && activeNoticeId === editingNoticeId) {
        loadActiveNotice(activeNoticeId);
      }
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSavingNotice(false);
    }
  };

  const handleConfirmDeleteNotice = async () => {
    if (!deleteTarget) return;
    setDeletingNotice(true);
    try {
      await eventsApi.deleteNotice(deleteTarget._id);
      onBanner('success', 'Camp notice removed.');
      if (activeNoticeId === deleteTarget._id) {
        setActiveNoticeId(null);
        setActiveNotice(null);
      }
      setDeleteTarget(null);
      loadNotices();
      loadOverview();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setDeletingNotice(false);
    }
  };

  // ── Full-Page Check Votes Handlers ─────────────────────────────────────────
  const openCheckVotesPanel = (notice) => {
    setActiveNoticeId(notice._id);
    setVoteWingFilter('ALL');
    setVoteYearFilter('all');
    setVoteSearch('');
    setNotifyVotingEmail(false);
    setNotifyNominatedByEmail(false);
    hydrateNoticeForVotes(notice);
    loadActiveNotice(notice._id);
  };

  const closeCheckVotesPanel = () => {
    setActiveNoticeId(null);
    setActiveNotice(null);
    loadNotices();
    loadOverview();
  };

  const handleToggleCampVoting = async (wantOpen) => {
    if (!activeNotice?._id) return;
    setUpdatingVoting(true);
    try {
      const res = await eventsApi.updateCampVoting(activeNotice._id, {
        votingOpen: wantOpen,
        votingDeadline: voteDeadlineInput ? new Date(voteDeadlineInput).toISOString() : null,
        notifyByEmail: wantOpen && notifyVotingEmail,
      });
      if (res?.data) hydrateNoticeForVotes(res.data);
      const mailInfo = res?.emailNotification;
      const mailSuffix = mailInfo
        ? mailInfo.error
          ? ` (Email error: ${mailInfo.error})`
          : ` • Notified ${mailInfo.sent} cadet(s)`
        : '';
      onBanner('success', `${wantOpen ? 'Voting opened' : 'Voting closed'}${mailSuffix}.`);
      setNotifyVotingEmail(false);
      loadNotices();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setUpdatingVoting(false);
    }
  };

  const handleSaveSelections = async () => {
    if (!activeNotice?._id) return;
    setSavingNominations(true);
    try {
      const nominations = Object.entries(nominationDecisions).map(([cadetId, status]) => ({
        cadetId,
        status,
      }));
      const res = await eventsApi.nominateCadets(
        activeNotice._id,
        nominations,
        notifyNominatedByEmail
      );
      const mailInfo = res?.emailNotification;
      const mailSuffix = mailInfo
        ? mailInfo.error
          ? ` (Email error: ${mailInfo.error})`
          : ` • Email sent to ${mailInfo.sent} nominated cadet(s)`
        : '';
      onBanner('success', `Selections saved.${mailSuffix}`);
      setNotifyNominatedByEmail(false);
      await loadActiveNotice(activeNotice._id);
      loadNotices();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSavingNominations(false);
    }
  };

  // ── Camp Claims Approve / Reject ───────────────────────────────────────────
  const handleApproveClaim = async (claim) => {
    setProcessingClaimId(claim._id);
    try {
      await eventsApi.verifyClaim(claim._id, { status: 'verified' });
      onBanner(
        'success',
        claim.isPastCampClaim
          ? 'Past camp claim verified. Exam eligibility updated.'
          : 'Post-camp report verified and synced to camp notice.'
      );
      loadClaims();
      loadOverview();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setProcessingClaimId(null);
    }
  };

  const handleConfirmRejectClaim = async () => {
    if (!rejectTarget) return;
    setProcessingClaimId(rejectTarget._id);
    try {
      await eventsApi.verifyClaim(rejectTarget._id, {
        status: 'rejected',
        rejectionReason: rejectReason.trim() || 'Information could not be verified.',
      });
      onBanner('success', 'Claim rejected.');
      setRejectTarget(null);
      setRejectReason('');
      loadClaims();
      loadOverview();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setProcessingClaimId(null);
    }
  };

  // ── Toggle Expanded Camp Names in Camp Records ─────────────────────────────
  const toggleRecordExpand = (id) => {
    setExpandedRecordIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ── CSV Export for Camp Records ────────────────────────────────────────────
  const exportRecordsCSV = () => {
    if (!records.length) {
      onBanner('error', 'No records available to export.');
      return;
    }
    const headers = ['Regimental No', 'Name', 'Year', 'Camps Done', 'Highlights', 'Exam Status'];
    const rows = records.map((row) => [
      `"${row.regimentalNo}"`,
      `"${row.name}"`,
      `"${formatYearLabel(row.year)}"`,
      `"${(row.camps || []).join('; ')}"`,
      `"${(row.achievements || []).join('; ')}"`,
      `"${row.examEligibility === 'ELIGIBLE' ? 'Eligible' : 'Needs Camp'}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `AUS_NCC_Camp_Records_${new Date().getFullYear()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ── Filtered / Paginated Slices ────────────────────────────────────────────
  const pagedNotices = useMemo(() => {
    const start = (noticePage - 1) * PAGE_SIZE;
    return notices.slice(start, start + PAGE_SIZE);
  }, [notices, noticePage]);

  const filteredApplicants = useMemo(() => {
    const list = activeNotice?.applicants || [];
    const q = voteSearch.trim().toLowerCase();
    return list.filter((a) => {
      if (voteWingFilter !== 'ALL' && a.wing !== voteWingFilter) return false;
      if (voteYearFilter !== 'all' && String(Number(a.year)) !== voteYearFilter) return false;
      if (q) {
        const hay = `${a.name || ''} ${a.regimentalNo || ''} ${a.specialSkills || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeNotice, voteWingFilter, voteYearFilter, voteSearch]);

  const pagedApplicants = useMemo(() => {
    const start = (votePage - 1) * PAGE_SIZE;
    return filteredApplicants.slice(start, start + PAGE_SIZE);
  }, [filteredApplicants, votePage]);

  const selectionCounts = useMemo(() => {
    const list = activeNotice?.applicants || [];
    let sd = 0;
    let sw = 0;
    list.forEach((a) => {
      const dec = nominationDecisions[String(a.cadetId)] ?? a.status;
      if (dec === 'nominated' || dec === 'attended') {
        if (a.wing === 'SW') sw += 1;
        else sd += 1;
      }
    });
    return { sd, sw, total: sd + sw, interested: list.length };
  }, [activeNotice, nominationDecisions]);

  const pagedRecords = useMemo(() => {
    const start = (recordPage - 1) * PAGE_SIZE;
    return records.slice(start, start + PAGE_SIZE);
  }, [records, recordPage]);

  const pagedClaims = useMemo(() => {
    const start = (claimsPage - 1) * PAGE_SIZE;
    return claims.slice(start, start + PAGE_SIZE);
  }, [claims, claimsPage]);

  const honourYears = useMemo(() => {
    const set = new Set();
    honourRoll.forEach((r) => {
      if (r.yearAttended) set.add(String(r.yearAttended));
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [honourRoll]);

  const filteredHonour = useMemo(() => {
    const q = honourSearch.trim().toLowerCase();
    return honourRoll.filter((r) => {
      if (honourYearFilter !== 'all' && String(r.yearAttended) !== honourYearFilter) return false;
      if (honourTypeFilter !== 'all' && r.campType !== honourTypeFilter) return false;
      if (q) {
        const hay = `${r.name || ''} ${r.regimentalNo || ''} ${r.campName || ''} ${r.achievements || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [honourRoll, honourSearch, honourYearFilter, honourTypeFilter]);

  const pagedHonour = useMemo(() => {
    const start = (honourPage - 1) * PAGE_SIZE;
    return filteredHonour.slice(start, start + PAGE_SIZE);
  }, [filteredHonour, honourPage]);

  const pendingPast = overview?.pendingPastClaimsCount ?? 0;
  const pendingFeedback = overview?.pendingFeedbackCount ?? 0;
  const eligible2 = overview?.completedByYear?.secondYear;
  const eligible3 = overview?.completedByYear?.thirdYear;
  const needs2 = overview?.pendingByYear?.secondYear;
  const needs3 = overview?.pendingByYear?.thirdYear;

  return (
    <div className="camp-dashboard">
      {/* ── Header Card ─────────────────────────────────────────────────────── */}
      <div className="card camp-demography-card">
        <div className="camp-demography-inner">
          <div className="camp-demography-content">
            <h1 className="camp-main-heading">Camp Management</h1>
            <p className="camp-sub-heading">
              Publish camp notices, review interested cadets, track B &amp; C exam eligibility, verify claims, and maintain the Roll of Honour across 3 Assam Bn SD &amp; 62 Assam Bn SW.
            </p>
          </div>
          <div className="camp-demography-actions">
            <button
              type="button"
              className="btn-create-camp-notice"
              onClick={openCreateModal}
            >
              + Publish Notice
            </button>
          </div>
        </div>
      </div>

      {/* ── Summary Strip (single flat bar with dividers, year-split) ───────── */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          marginBottom: '22px',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '16px 20px', borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <span className="camp-metric-label">Open Vacancies</span>
          <span style={{ fontSize: '1.55rem', fontWeight: 700, color: '#0f172a', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {overview ? overview.totalActiveVacancies : '—'}
          </span>
        </div>

        <div style={{ padding: '16px 20px', borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <span className="camp-metric-label">Exam Eligible</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
            <span>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>2nd Yr: </span>
              <strong style={{ fontSize: '1.3rem', color: '#15803d' }}>{eligible2 ?? '—'}</strong>
            </span>
            <span style={{ color: '#cbd5e1' }}>|</span>
            <span>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>3rd Yr: </span>
              <strong style={{ fontSize: '1.3rem', color: '#15803d' }}>{eligible3 ?? '—'}</strong>
            </span>
          </div>
        </div>

        <div style={{ padding: '16px 20px', borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <span className="camp-metric-label">Needs Camp</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
            <span>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>2nd Yr: </span>
              <strong style={{ fontSize: '1.3rem', color: '#b91c1c' }}>{needs2 ?? '—'}</strong>
            </span>
            <span style={{ color: '#cbd5e1' }}>|</span>
            <span>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>3rd Yr: </span>
              <strong style={{ fontSize: '1.3rem', color: '#b91c1c' }}>{needs3 ?? '—'}</strong>
            </span>
          </div>
        </div>

        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <span className="camp-metric-label">Pending Claims</span>
          <span style={{ fontSize: '1.55rem', fontWeight: 700, color: '#b45309', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {overview ? overview.pendingClaimsCount : '—'}
          </span>
          {overview && (
            <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
              {pendingPast} past · {pendingFeedback} post-camp report
            </span>
          )}
        </div>
      </div>

      {/* ── Clean 4-Tab Bar (Option 1) ──────────────────────────────────────── */}
      <div className="camp-tabs-nav">
        <button
          type="button"
          className={`camp-tab-btn${activeTab === 'notices' ? ' active' : ''}`}
          onClick={() => {
            setActiveTab('notices');
            setActiveNoticeId(null);
            setActiveNotice(null);
          }}
        >
          Camp Notices
        </button>

        <button
          type="button"
          className={`camp-tab-btn${activeTab === 'records' ? ' active' : ''}`}
          onClick={() => setActiveTab('records')}
        >
          Camp Records
        </button>

        <button
          type="button"
          className={`camp-tab-btn${activeTab === 'claims' ? ' active' : ''}`}
          onClick={() => setActiveTab('claims')}
        >
          Camp Claims
          {overview?.pendingClaimsCount > 0 && (
            <span className="camp-tab-count">{overview.pendingClaimsCount}</span>
          )}
        </button>

        <button
          type="button"
          className={`camp-tab-btn${activeTab === 'honour' ? ' active' : ''}`}
          onClick={() => setActiveTab('honour')}
        >
          Roll of Honour
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: CAMP NOTICES (Table View + Full-Page Check Votes Panel)        */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'notices' && !activeNoticeId && (
        <div style={flatTableWrapStyle}>
          <div style={flatToolbarStyle}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <input
                type="text"
                className="camp-search-input"
                placeholder="Search camp title or venue…"
                value={noticeSearch}
                onChange={(e) => setNoticeSearch(e.target.value)}
              />
              <select
                className="camp-select-filter"
                value={noticeTypeFilter}
                onChange={(e) => setNoticeTypeFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                {CAMP_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              <select
                className="camp-select-filter"
                value={noticeStatusFilter}
                onChange={(e) => setNoticeStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="published">Published</option>
                <option value="selection_closed">Selection Closed</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          {loadingNotices ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading camp notices…</div>
          ) : notices.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>No camp notices found</div>
              <div style={{ fontSize: '0.84rem' }}>Publish a notice to share upcoming camp details and vacancies.</div>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="camp-table" style={{ margin: 0, minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th>Camp</th>
                      <th>Dates</th>
                      <th>Vacancies</th>
                      <th>Votes</th>
                      <th>Voting</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedNotices.map((n) => {
                      const applicantCount = (n.applicants || []).length;
                      const sdVac = n.vacancies?.sd || 0;
                      const swVac = n.vacancies?.sw || 0;
                      const isOpen = Boolean(n.votingOpen) && n.status === 'published';

                      return (
                        <tr key={n._id}>
                          <td>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>{n.title}</div>
                            <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 2 }}>
                              {getCampTypeLabel(n.campType)} · {n.location || 'Silchar'}
                            </div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap', fontSize: '0.84rem' }}>
                            {formatDate(n.startDate)} – {formatDate(n.endDate)}
                          </td>
                          <td style={{ whiteSpace: 'nowrap', fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' }}>
                            {is62AB ? (Number(n.vacancies?.total) || (sdVac + swVac)) : `SD ${sdVac} · SW ${swVac}`}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '5px 12px', fontSize: '0.78rem', fontWeight: 600 }}
                              onClick={() => openCheckVotesPanel(n)}
                            >
                              Check Votes ({applicantCount})
                            </button>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className={`badge ${isOpen ? 'badge-green' : 'badge-gray'}`}>
                              {isOpen ? 'Open' : 'Closed'}
                            </span>
                            {isOpen && n.votingDeadline && (
                              <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2 }}>
                                Until {formatDateTimeIST(n.votingDeadline)}
                              </div>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className={`badge ${n.status === 'published' ? 'badge-blue' : 'badge-gray'}`}>
                              {NOTICE_STATUS_LABELS[n.status] || n.status}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              style={iconBtnStyle}
                              title="Edit Notice"
                              onClick={() => openEditModal(n)}
                            >
                              <EditIcon />
                            </button>
                            <button
                              type="button"
                              style={{ ...iconBtnStyle, color: '#dc2626' }}
                              title="Delete Notice"
                              onClick={() => setDeleteTarget(n)}
                            >
                              <TrashIcon />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={noticePage}
                totalItems={notices.length}
                pageSize={PAGE_SIZE}
                onPageChange={setNoticePage}
              />
            </>
          )}
        </div>
      )}

      {/* ── Full-Page Live Check Votes / Nomination Panel ───────────────────── */}
      {activeTab === 'notices' && activeNoticeId && (
        <div style={flatTableWrapStyle}>
          {/* Panel Header */}
          <div style={{ ...flatToolbarStyle, alignItems: 'flex-start' }}>
            <div style={{ minWidth: 260, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={closeCheckVotesPanel}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: 'var(--navy, #1a237e)',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  ← Back to Notices
                </button>
                <span style={{ color: '#cbd5e1' }}>·</span>
                <span className={`badge ${activeNotice?.votingOpen ? 'badge-green' : 'badge-gray'}`}>
                  {activeNotice?.votingOpen ? 'Voting Open' : 'Voting Closed'}
                </span>
              </div>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: '#0f172a' }}>
                {activeNotice?.title || 'Camp Voting Panel'}
              </h2>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
                {activeNotice?.location || 'Silchar'} · {formatDate(activeNotice?.startDate)} – {formatDate(activeNotice?.endDate)} · Vacancies:{' '}
                <strong style={{ color: '#0f172a' }}>
                  SD {activeNotice?.vacancies?.sd || 0} · SW {activeNotice?.vacancies?.sw || 0}
                </strong>
              </div>
            </div>

            {/* Voting Controls (date/time closing + optional notify + refresh) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <input
                type="datetime-local"
                className="camp-select-filter"
                style={{ fontSize: '0.78rem', padding: '5px 8px' }}
                value={voteDeadlineInput}
                onChange={(e) => setVoteDeadlineInput(e.target.value)}
                title="Optional closing date & time"
              />
              {!activeNotice?.votingOpen && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={notifyVotingEmail}
                    onChange={(e) => setNotifyVotingEmail(e.target.checked)}
                  />
                  <span>Notify unit</span>
                </label>
              )}
              <button
                type="button"
                className={activeNotice?.votingOpen ? 'btn-secondary' : 'btn-primary'}
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                disabled={updatingVoting || activeNotice?.status === 'completed'}
                onClick={() => handleToggleCampVoting(!activeNotice?.votingOpen)}
              >
                {updatingVoting ? 'Updating…' : activeNotice?.votingOpen ? 'Close Voting' : 'Open Voting'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                disabled={loadingActiveNotice}
                onClick={() => loadActiveNotice(activeNoticeId)}
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          {/* Filter Strip with reusable WingFilter dropdown (NO pills, NO Wing column) */}
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid #e2e8f0',
              background: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <WingFilter
                id="camp-vote-wing-filter"
                value={voteWingFilter}
                onChange={setVoteWingFilter}
              />
              <select
                className="camp-select-filter"
                value={voteYearFilter}
                onChange={(e) => setVoteYearFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
              </select>
              <input
                type="text"
                className="camp-search-input"
                style={{ minWidth: 200 }}
                placeholder="Search name or reg. no…"
                value={voteSearch}
                onChange={(e) => setVoteSearch(e.target.value)}
              />
            </div>

            <div style={{ fontSize: '0.8rem', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
              Interested: <strong style={{ color: '#0f172a' }}>{selectionCounts.interested}</strong> · Selected:{' '}
              <strong style={{ color: '#0f172a' }}>
                {selectionCounts.total} / {(activeNotice?.vacancies?.sd || 0) + (activeNotice?.vacancies?.sw || 0)}
              </strong>{' '}
              (SD {selectionCounts.sd}/{activeNotice?.vacancies?.sd || 0} · SW {selectionCounts.sw}/{activeNotice?.vacancies?.sw || 0})
            </div>
          </div>

          {loadingActiveNotice && !activeNotice ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading interested cadets…</div>
          ) : filteredApplicants.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                {(activeNotice?.applicants || []).length === 0 ? 'No votes yet' : 'No matching cadets'}
              </div>
              <div style={{ fontSize: '0.84rem' }}>
                {activeNotice?.votingOpen
                  ? 'Interested cadets will appear here when you click Refresh.'
                  : 'Click Open Voting above to let eligible cadets express interest.'}
              </div>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="camp-table" style={{ margin: 0, minWidth: 740 }}>
                  <thead>
                    <tr>
                      <th>Reg. No.</th>
                      <th>Name</th>
                      <th>Year</th>
                      <th>Att%</th>
                      <th>Past Camp</th>
                      <th>Skills</th>
                      <th>Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedApplicants.map((app) => {
                      const curStatus = nominationDecisions[String(app.cadetId)] || app.status || 'applied';
                      const attVal = app.attendancePercent;
                      const hasAtt = attVal !== null && attVal !== undefined;
                      return (
                        <tr key={String(app.cadetId)}>
                          <td style={{ fontWeight: 600, color: 'var(--navy, #1a237e)', whiteSpace: 'nowrap' }}>
                            {app.regimentalNo}
                          </td>
                          <td style={{ fontWeight: 500 }}>{app.name}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatYearLabel(app.year)}</td>
                          <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {hasAtt ? (
                              <strong style={{ color: attVal >= 75 ? '#15803d' : '#b91c1c' }}>{attVal}%</strong>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>—</span>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {app.hasAttendedPastCamp ? (
                              <span className="badge badge-gray">Camp Done</span>
                            ) : (
                              <span className="badge badge-gold">Needs Camp</span>
                            )}
                          </td>
                          <td style={{ fontSize: '0.8rem', color: '#475569', maxWidth: 200 }}>
                            {app.specialSkills || '—'}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <select
                              className="camp-select-filter"
                              style={{ padding: '4px 8px', fontSize: '0.8rem' }}
                              value={curStatus}
                              onChange={(e) => setNominationDecisions((prev) => ({
                                ...prev,
                                [String(app.cadetId)]: e.target.value,
                              }))}
                            >
                              <option value="applied">Applied</option>
                              <option value="nominated">Nominated</option>
                              <option value="standby">Standby</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={votePage}
                totalItems={filteredApplicants.length}
                pageSize={PAGE_SIZE}
                onPageChange={setVotePage}
              />
            </>
          )}

          {/* Save Selections Bar */}
          <div
            style={{
              padding: '12px 16px',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={notifyNominatedByEmail}
                onChange={(e) => setNotifyNominatedByEmail(e.target.checked)}
              />
              <span>Notify nominated cadets by email (BCC)</span>
            </label>
            <button
              type="button"
              className="btn-primary"
              disabled={savingNominations || (activeNotice?.applicants || []).length === 0}
              onClick={handleSaveSelections}
            >
              {savingNominations ? 'Saving…' : 'Save Selections'}
            </button>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: CAMP RECORDS (No Dept. col, plain camp names + expandable)     */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'records' && (
        <div style={flatTableWrapStyle}>
          <div style={flatToolbarStyle}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <input
                type="text"
                className="camp-search-input"
                placeholder="Search reg. no. or name…"
                value={recordSearch}
                onChange={(e) => setRecordSearch(e.target.value)}
              />
              <select
                className="camp-select-filter"
                value={recordYearFilter}
                onChange={(e) => setRecordYearFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="2nd Year">2nd Year</option>
                <option value="3rd Year">3rd Year</option>
              </select>
              <select
                className="camp-select-filter"
                value={recordEligibilityFilter}
                onChange={(e) => setRecordEligibilityFilter(e.target.value)}
              >
                <option value="all">All Exam Status</option>
                <option value="ELIGIBLE">Eligible</option>
                <option value="PENDING_CAMP">Needs Camp</option>
              </select>
            </div>
            <button type="button" className="btn-secondary" onClick={exportRecordsCSV}>
              Export CSV
            </button>
          </div>

          {loadingRecords ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading camp records…</div>
          ) : records.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>No cadet records found</div>
              <div style={{ fontSize: '0.84rem' }}>Try adjusting the search or filters.</div>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="camp-table" style={{ margin: 0, minWidth: 680 }}>
                  <thead>
                    <tr>
                      <th>Reg. No.</th>
                      <th>Name</th>
                      <th>Year</th>
                      <th>Camps Done</th>
                      <th>Highlights</th>
                      <th>Exam Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRecords.map((c) => {
                      const campNames = Array.isArray(c.camps) ? c.camps : [];
                      const isExpanded = expandedRecordIds.has(String(c._id));
                      return (
                        <tr key={c._id} style={{ verticalAlign: 'top' }}>
                          <td style={{ fontWeight: 600, color: 'var(--navy, #1a237e)', whiteSpace: 'nowrap' }}>
                            {c.regimentalNo}
                          </td>
                          <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{c.name}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatYearLabel(c.year)}</td>
                          <td>
                            {campNames.length === 0 ? (
                              <span style={{ color: '#94a3b8' }}>—</span>
                            ) : campNames.length === 1 ? (
                              <span style={{ fontWeight: 500 }}>{campNames[0]}</span>
                            ) : (
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: 500 }}>{campNames[0]}</span>
                                  <button
                                    type="button"
                                    onClick={() => toggleRecordExpand(String(c._id))}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      padding: 0,
                                      fontSize: '0.76rem',
                                      fontWeight: 600,
                                      color: 'var(--navy, #1a237e)',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {isExpanded ? 'Hide ▴' : `+${campNames.length - 1} more ▾`}
                                  </button>
                                </div>
                                {isExpanded && (
                                  <div
                                    style={{
                                      marginTop: 6,
                                      paddingTop: 6,
                                      borderTop: '1px solid #e2e8f0',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 3,
                                      fontSize: '0.8rem',
                                      color: '#475569',
                                    }}
                                  >
                                    {campNames.map((name, i) => (
                                      <span key={i}>{name}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td style={{ fontSize: '0.82rem', color: '#475569' }}>
                            {c.achievements && c.achievements.length > 0
                              ? c.achievements.join(', ')
                              : <span style={{ color: '#94a3b8' }}>—</span>}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {c.examEligibility === 'ELIGIBLE' ? (
                              <span className="badge badge-green">Eligible</span>
                            ) : (
                              <span className="badge badge-red">Needs Camp</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={recordPage}
                totalItems={records.length}
                pageSize={PAGE_SIZE}
                onPageChange={setRecordPage}
              />
            </>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: CAMP CLAIMS (Past Claims + Post-Camp Reports)                  */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'claims' && (
        <div style={flatTableWrapStyle}>
          <div style={flatToolbarStyle}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="camp-select-filter"
                value={claimsFilter}
                onChange={(e) => setClaimsFilter(e.target.value)}
              >
                <option value="pending">Pending Only</option>
                <option value="all">All Claims</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
              </select>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Past camp declarations and post-camp achievement reports awaiting review.
              </span>
            </div>
          </div>

          {loadingClaims ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading claims…</div>
          ) : claims.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                {claimsFilter === 'pending'
                  ? 'No pending claims'
                  : claimsFilter === 'verified'
                  ? 'No verified claims'
                  : claimsFilter === 'rejected'
                  ? 'No rejected claims'
                  : 'No claims found'}
              </div>
              <div style={{ fontSize: '0.84rem' }}>
                {claimsFilter === 'pending'
                  ? 'All submitted past camps and post-camp reports have been reviewed.'
                  : 'Try switching the status filter above.'}
              </div>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="camp-table" style={{ margin: 0, minWidth: 780 }}>
                  <thead>
                    <tr>
                      <th>Reg. No.</th>
                      <th>Name</th>
                      <th>Camp &amp; Dates</th>
                      <th>Source</th>
                      <th>Achievement</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedClaims.map((claim) => {
                      const busy = processingClaimId === claim._id;
                      return (
                        <tr key={claim._id}>
                          <td style={{ fontWeight: 600, color: 'var(--navy, #1a237e)', whiteSpace: 'nowrap' }}>
                            {claim.regimentalNo}
                          </td>
                          <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{claim.name}</td>
                          <td>
                            <div style={{ fontWeight: 500 }}>{claim.campName}</div>
                            <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                              {claim.location || 'Silchar'} · {claim.datesRange || claim.yearAttended || '—'}
                            </div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className={`badge ${claim.isPastCampClaim ? 'badge-gray' : 'badge-blue'}`}>
                              {claim.isPastCampClaim ? 'Past Claim' : 'Post-Camp Report'}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.82rem', color: '#334155', maxWidth: 190 }}>
                            {claim.achievements || <span style={{ color: '#94a3b8' }}>—</span>}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {claim.verificationStatus === 'verified' && <span className="badge badge-green">Verified</span>}
                            {claim.verificationStatus === 'pending' && <span className="badge badge-gold">Pending</span>}
                            {claim.verificationStatus === 'rejected' && <span className="badge badge-red">Rejected</span>}
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {claim.verificationStatus === 'pending' ? (
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn-primary"
                                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                                  disabled={busy}
                                  onClick={() => handleApproveClaim(claim)}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn-danger"
                                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                                  disabled={busy}
                                  onClick={() => {
                                    setRejectTarget(claim);
                                    setRejectReason('');
                                  }}
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Reviewed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={claimsPage}
                totalItems={claims.length}
                pageSize={PAGE_SIZE}
                onPageChange={setClaimsPage}
              />
            </>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: ROLL OF HONOUR (Prestigious Camps + Verified Awards)           */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'honour' && (
        <div style={flatTableWrapStyle}>
          <div style={flatToolbarStyle}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <input
                type="text"
                className="camp-search-input"
                placeholder="Search cadet, camp, or award…"
                value={honourSearch}
                onChange={(e) => setHonourSearch(e.target.value)}
              />
              <select
                className="camp-select-filter"
                value={honourYearFilter}
                onChange={(e) => setHonourYearFilter(e.target.value)}
              >
                <option value="all">All Years</option>
                {honourYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <select
                className="camp-select-filter"
                value={honourTypeFilter}
                onChange={(e) => setHonourTypeFilter(e.target.value)}
              >
                <option value="all">All Honours</option>
                {CAMP_TYPES.filter((t) => t.value !== 'SOCIAL_SERVICE').map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          {loadingHonour ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Roll of Honour…</div>
          ) : filteredHonour.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>No honour records found</div>
              <div style={{ fontSize: '0.84rem' }}>
                Verified national, attachment, adventure, international camps, and camp awards appear here automatically.
              </div>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="camp-table" style={{ margin: 0, minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th>Year</th>
                      <th>Cadet</th>
                      <th>Wing</th>
                      <th>Camp</th>
                      <th>Recognition</th>
                      <th>Certificate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedHonour.map((r) => (
                      <tr key={r._id}>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {r.yearAttended || '—'}
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{r.name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{r.regimentalNo}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className="badge badge-gray">{r.wing === 'SW' ? 'SW' : 'SD'}</span>
                        </td>
                        <td>{r.campName}</td>
                        <td style={{ fontSize: '0.84rem' }}>
                          {r.achievements ? (
                            <span style={{ fontWeight: 500, color: '#0f172a' }}>{r.achievements}</span>
                          ) : (
                            <span style={{ color: '#64748b' }}>{getCampTypeLabel(r.campType)}</span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.8rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                          {r.certificateNo || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={honourPage}
                totalItems={filteredHonour.length}
                pageSize={PAGE_SIZE}
                onPageChange={setHonourPage}
              />
            </>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: PUBLISH / EDIT CAMP NOTICE                                   */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {noticeModalOpen && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setNoticeModalOpen(false)}>
          <div className="modal-box modal-lg">
            <div className="modal-header">
              <div>
                <h3 className="modal-title">{editingNoticeId ? 'Edit Camp Notice' : 'Publish Camp Notice'}</h3>
                {!editingNoticeId && (
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                    Open voting later inside Check Votes with an optional closing date &amp; time.
                  </div>
                )}
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setNoticeModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveNotice}>
              <div className="modal-body">
                {/* Quiet collapsible paste bar (create mode) */}
                {!editingNoticeId && (
                  <div
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                      background: '#f8fafc',
                      marginBottom: 16,
                      overflow: 'hidden',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setShowPasteBar((prev) => !prev)}
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'transparent',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: '#334155',
                        cursor: 'pointer',
                      }}
                    >
                      <span>Paste circular text to auto-fill</span>
                      <span style={{ color: '#64748b', fontWeight: 500 }}>
                        {showPasteBar ? 'Hide ▴' : 'Show ▾'}
                      </span>
                    </button>
                    {showPasteBar && (
                      <div style={{ padding: '0 14px 12px', borderTop: '1px solid #e2e8f0' }}>
                        <textarea
                          rows="3"
                          className="form-textarea"
                          style={{ marginTop: 10, background: '#ffffff', fontSize: '0.82rem' }}
                          placeholder="Paste message text (title, venue, dd-mm-yyyy dates, SD/SW slots)…"
                          value={rawCircularText}
                          onChange={(e) => setRawCircularText(e.target.value)}
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            Extracts title, category, venue, dates, and slots — review before publishing.
                          </span>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => setRawCircularText('')}
                              style={{ background: 'none', border: 'none', fontSize: '0.78rem', color: '#64748b', cursor: 'pointer' }}
                            >
                              Clear
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '5px 12px', fontSize: '0.78rem' }}
                              onClick={handleAutoFillCircular}
                            >
                              Auto-fill Fields
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Camp Title *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Combined Annual Training Camp (CATC-II) 2027"
                    value={noticeForm.title}
                    onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Category *</label>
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
                    <label className="form-label">Venue / Location *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Srikona, Silchar"
                      value={noticeForm.location}
                      onChange={(e) => setNoticeForm({ ...noticeForm, location: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Start Date *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={noticeForm.startDate}
                      onChange={(e) => setNoticeForm({ ...noticeForm, startDate: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Date *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={noticeForm.endDate}
                      onChange={(e) => setNoticeForm({ ...noticeForm, endDate: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  {is62AB ? (
                    <div className="form-group">
                      <label className="form-label">Vacancies</label>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={noticeForm.vacancies.sw}
                        onChange={(e) => setNoticeForm({
                          ...noticeForm,
                          vacancies: { sd: 0, sw: e.target.value },
                        })}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="form-group">
                        <label className="form-label">SD Slots</label>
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
                        <label className="form-label">SW Slots</label>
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
                    </>
                  )}
                  <div className="form-group">
                    <label className="form-label">Certificate</label>
                    <select
                      className="form-select"
                      value={noticeForm.eligibleCert}
                      onChange={(e) => setNoticeForm({ ...noticeForm, eligibleCert: e.target.value })}
                    >
                      <option value="all">Both B &amp; C</option>
                      <option value="B">B Only</option>
                      <option value="C">C Only</option>
                    </select>
                  </div>
                </div>

                {editingNoticeId && (
                  <div className="form-group">
                    <label className="form-label">Notice Status</label>
                    <select
                      className="form-select"
                      value={noticeForm.status}
                      onChange={(e) => setNoticeForm({ ...noticeForm, status: e.target.value })}
                    >
                      <option value="published">Published</option>
                      <option value="selection_closed">Selection Closed</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                {!editingNoticeId ? (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: '#334155', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={notifyCampByEmail}
                      onChange={(e) => setNotifyCampByEmail(e.target.checked)}
                    />
                    <span>Notify eligible cadets by email (BCC)</span>
                  </label>
                ) : <span />}

                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn-secondary" onClick={() => setNoticeModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={savingNotice}>
                    {savingNotice ? 'Saving…' : editingNoticeId ? 'Save Changes' : 'Publish Notice'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: CONFIRM DELETE NOTICE                                        */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {deleteTarget && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setDeleteTarget(null)}>
          <div className="modal-box" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 className="modal-title">Delete Camp Notice</h3>
              <button type="button" className="modal-close-btn" onClick={() => setDeleteTarget(null)}>✕</button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#334155', lineHeight: 1.5 }}>
                Remove <strong>{deleteTarget.title}</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button
                type="button"
                className="btn-danger"
                disabled={deletingNotice}
                onClick={handleConfirmDeleteNotice}
              >
                {deletingNotice ? 'Deleting…' : 'Delete Notice'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 3: REJECT CLAIM                                                 */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {rejectTarget && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setRejectTarget(null)}>
          <div className="modal-box" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h3 className="modal-title">Reject Claim</h3>
              <button type="button" className="modal-close-btn" onClick={() => setRejectTarget(null)}>✕</button>
            </div>
            <div className="modal-body">
              <p style={{ margin: '0 0 10px', fontSize: '0.84rem', color: '#475569' }}>
                Rejecting <strong>{rejectTarget.campName}</strong> for <strong>{rejectTarget.name}</strong>.
              </p>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Reason (shown to cadet)</label>
                <textarea
                  rows="3"
                  className="form-textarea"
                  placeholder="e.g. Details could not be matched with unit records."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={() => setRejectTarget(null)}>Cancel</button>
              <button
                type="button"
                className="btn-danger"
                disabled={processingClaimId === rejectTarget._id}
                onClick={handleConfirmRejectClaim}
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
