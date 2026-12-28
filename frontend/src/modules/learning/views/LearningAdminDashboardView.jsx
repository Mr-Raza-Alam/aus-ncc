import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { learningApi } from '../services/learningApi';
import Pagination from '../../../components/Pagination/Pagination';
import { useUrlTab } from '../../../shared/utils/navigation';
import { formatDateIST, formatTimeIST, getTodayISTIso } from '../../../shared/utils/dateTime';
import './LearningAdminDashboardView.css';

const PAGE_SIZE = 10;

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

// ─── Constants & Official NCC Taxonomy (19 Subjects: 13 Common + 6 Specialised) ─
const NCC_COMMON_SUBJECTS = [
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
];

const NCC_SPECIALISED_SUBJECTS = [
  { code: 'AF', name: 'Armed Forces' },
  { code: 'MR', name: 'Map Reading' },
  { code: 'FCBC', name: 'Field Craft and Battle Craft' },
  { code: 'INF', name: 'Introduction to Infantry Weapons and Equipment' },
  { code: 'MH', name: 'Military History' },
  { code: 'COM', name: 'Communication' },
];

const ALL_NCC_SUBJECTS = [...NCC_COMMON_SUBJECTS, ...NCC_SPECIALISED_SUBJECTS];
const NCC_SUBJECTS = ALL_NCC_SUBJECTS.map(s => s.name);

async function computeFileSha256(file) {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const CERT_OPTIONS = ['B', 'C', 'All'];
const YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year'];
const FILE_TYPES = ['PDF', 'Video', 'PPT', 'Doc', 'Link'];

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 KB';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function safeArray(res, key = null) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (key && Array.isArray(res[key])) return res[key];
  if (key && Array.isArray(res.data?.[key])) return res.data[key];
  if (Array.isArray(res.questions)) return res.questions;
  if (Array.isArray(res.resources)) return res.resources;
  if (Array.isArray(res.tests)) return res.tests;
  if (Array.isArray(res.submissions)) return res.submissions;
  if (Array.isArray(res.pyqs)) return res.pyqs;
  return [];
}

function fileIcon(type) {
  const icons = { PDF: '📄', pdf: '📄', Video: '🎬', PPT: '📊', Doc: '📝', doc: '📝', Link: '🔗' };
  return icons[type] || '📁';
}

function difficultyBadge(d) {
  const cls = { Easy: 'badge-green', Medium: 'badge-gold', Hard: 'badge-red' };
  return <span className={`badge ${cls[d] || 'badge-gray'}`}>{d}</span>;
}

function certBadge(cert) {
  const cls = { B: 'badge-blue', C: 'badge-purple', All: 'badge-navy', all: 'badge-navy' };
  return <span className={`badge ${cls[cert] || 'badge-gray'}`}>{cert === 'all' || cert === 'All' ? 'All (B & C)' : `${cert}-Cert`}</span>;
}

function statusBadge(status) {
  return status === 'published'
    ? <span className="badge badge-green">Published</span>
    : <span className="badge badge-gray">Draft</span>;
}

// ─── Spinner ─────────────────────────────────────────────────────────────────
function Spinner({ sm }) {
  return <span className={`inline-spinner${sm ? ' spinner-sm' : ''}`} />;
}

// ─── Modal Shell ─────────────────────────────────────────────────────────────
function Modal({ title, onClose, children, large }) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={`modal-box${large ? ' modal-lg' : ''}`}>
        <div className="modal-header">
          <h3 className="modal-title">{title}</h3>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── Toggle Switch ────────────────────────────────────────────────────────────
function Toggle({ checked, onChange }) {
  return (
    <label className="toggle-switch">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="toggle-slider" />
    </label>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 1 — Syllabus & Study Resources
// ═══════════════════════════════════════════════════════════════════════════════
function ResourcesTab({ onBanner, onChanged = () => {} }) {
  const [resources, setResources] = useState([]);
  const [syllabusSubjects, setSyllabusSubjects] = useState([]);
  const [loading, setLoading] = useState(true);

  // Consolidated Filter Popover state
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef(null);
  const [yearFilter, setYearFilter] = useState('All'); // 'All' | '1st Year' | '2nd Year' | '3rd Year'
  const [categoryFilter, setCategoryFilter] = useState('All'); // 'All' | 'Common' | 'Specialised'
  const [subjectFilter, setSubjectFilter] = useState('All'); // 'All' | subjectCode

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadMode, setUploadMode] = useState('file');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [syllabusTargetInfo, setSyllabusTargetInfo] = useState({ year: '2', cert: 'B', label: 'B-Certificate (2nd Year)' });

  const EMPTY_FORM = {
    title: '',
    description: '',
    resourceType: 'syllabus',
    isMasterSyllabus: true,
    subjectCode: 'SYLLABUS',
    topic: '',
    targetYear: 'all',
    targetCert: 'all',
    fileUrl: '',
    fileName: '',
    fileSize: 0,
    fileType: 'pdf',
  };

  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Right-Hand Manage Drawer state
  const [activeSubjectCode, setActiveSubjectCode] = useState(null);
  const [uploadingSlotCode, setUploadingSlotCode] = useState(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTopicForm, setCustomTopicForm] = useState({ title: '', targetYear: 'All Years', file: null });
  const [savingCustom, setSavingCustom] = useState(false);

  // Clear Subject / Delete Confirm Modal state
  const [clearTargetSubj, setClearTargetSubj] = useState(null);
  const [clearingSubj, setClearingSubj] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // { title, message, label, onConfirm }
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!filterOpen) return undefined;
    const handleOutside = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) {
        setFilterOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [filterOpen]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sylRes, resData] = await Promise.all([
        learningApi.getSyllabusSubjects({
          category: categoryFilter !== 'All' ? categoryFilter : undefined,
          targetYear: yearFilter !== 'All' ? yearFilter : undefined,
          subjectCode: subjectFilter !== 'All' ? subjectFilter : undefined,
        }),
        learningApi.getResources({ isMasterSyllabus: true }),
      ]);
      setSyllabusSubjects(Array.isArray(sylRes) ? sylRes : sylRes.data || []);
      setResources(Array.isArray(resData) ? resData : resData.data || []);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, yearFilter, subjectFilter, onBanner]);

  useEffect(() => { load(); }, [load]);

  const activeSubject = syllabusSubjects.find((s) => s.subjectCode === activeSubjectCode) || null;

  const handleDelete = (id, title) => {
    setConfirmAction({
      title: 'Delete Syllabus PDF',
      message: `Remove "${title || 'this resource'}"?`,
      label: 'Delete',
      onConfirm: async () => {
        await learningApi.deleteResource(id);
        onBanner('success', 'Resource deleted.');
        load();
        onChanged();
      },
    });
  };

  const openSyllabusModal = (cert = 'B', year = '2', label = 'B-Certificate (2nd Year)') => {
    setUploadMode('file');
    setSelectedFile(null);
    setSyllabusTargetInfo({ year, cert, label });

    const defaultTitle = cert === 'B'
      ? 'DG NCC B-Certificate Army Wing Revised Syllabus 2026-2027'
      : cert === 'C'
      ? 'DG NCC C-Certificate Army Wing Revised Syllabus 2026-2027'
      : 'DG NCC 1st Year Induction & Basic Training Syllabus 2026-2027';

    setForm({
      ...EMPTY_FORM,
      resourceType: 'syllabus',
      isMasterSyllabus: true,
      targetCert: cert,
      targetYear: year,
      subjectCode: 'SYLLABUS',
      title: defaultTitle,
      topic: 'Full Year Official Curriculum & Exam Mark Distribution',
    });
    setShowUploadModal(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 25 * 1024 * 1024) {
        onBanner('error', 'File size exceeds 25 MB limit.');
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let finalFileUrl = form.fileUrl;
      let finalFileName = form.fileName || 'document.pdf';
      let finalFileSize = form.fileSize || 0;
      let finalFileType = form.fileType || 'pdf';

      if (uploadMode === 'file') {
        if (!selectedFile && !form.fileUrl) {
          onBanner('error', 'Please choose a PDF file to upload.');
          setSaving(false);
          return;
        }
        if (selectedFile) {
          setUploadingFile(true);
          const uploadData = new FormData();
          uploadData.append('file', selectedFile);
          const upRes = await learningApi.uploadResourceFile(uploadData);
          if (!upRes.success || !upRes.data) {
            throw new Error(upRes.message || 'File upload failed.');
          }
          finalFileUrl = upRes.data.fileUrl;
          finalFileName = upRes.data.fileName;
          finalFileSize = upRes.data.fileSize;
          finalFileType = upRes.data.fileType;
          setUploadingFile(false);
        }
      } else if (!form.fileUrl || !form.fileUrl.startsWith('http')) {
        onBanner('error', 'Please provide a valid external URL (starting with http:// or https://)');
        setSaving(false);
        return;
      }

      await learningApi.createResource({
        ...form,
        resourceType: 'syllabus',
        isMasterSyllabus: true,
        fileUrl: finalFileUrl,
        fileName: finalFileName,
        fileSize: finalFileSize,
        fileType: finalFileType,
      });
      onBanner('success', `Official ${syllabusTargetInfo.label} Syllabus uploaded!`);
      setShowUploadModal(false);
      setSelectedFile(null);
      setForm(EMPTY_FORM);
      load();
      onChanged();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
      setUploadingFile(false);
    }
  };

  const uploadPdfToSlot = async ({ subjectCode, topicCode, title, targetYear, file, isCustom = false }) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onBanner('error', 'Only PDF files (.pdf) are allowed.');
      return;
    }
    const maxBytes = targetYear === 'All Years' ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      onBanner('error', `PDF exceeds the ${maxBytes / (1024 * 1024)} MB limit for this slot.`);
      return;
    }

    const fileHash = await computeFileSha256(file);
    const urlRes = await learningApi.getUploadUrl({
      subjectCode,
      targetYear,
      fileName: file.name,
      mimeType: 'application/pdf',
      fileSizeBytes: file.size,
      fileHash,
      isHandbook: targetYear === 'All Years',
    });

    const { uploadUrl, r2Key } = urlRes.data || urlRes;
    await learningApi.uploadToPresignedUrl(uploadUrl, file);

    await learningApi.saveTopicUpload(subjectCode, {
      topicCode,
      title,
      targetYear,
      r2Key,
      fileName: file.name,
      fileSizeKB: Math.max(1, Math.round(file.size / 1024)),
      fileHash,
      isCustom,
    });
  };

  const handleSlotFilePick = async (subj, topic, file) => {
    if (!file) return;
    setUploadingSlotCode(topic.topicCode);
    try {
      await uploadPdfToSlot({
        subjectCode: subj.subjectCode,
        topicCode: topic.topicCode,
        title: topic.title,
        targetYear: topic.targetYear,
        file,
        isCustom: topic.isCustom,
      });
      onBanner('success', `Uploaded "${file.name}" for ${topic.title}.`);
      load();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setUploadingSlotCode(null);
    }
  };

  const handleRemoveTopicFile = (subj, topic) => {
    setConfirmAction({
      title: 'Remove Topic PDF',
      message: `Remove "${topic.fileName || topic.title}" from storage and clear this slot?`,
      label: 'Remove',
      onConfirm: async () => {
        setUploadingSlotCode(topic.topicCode);
        try {
          await learningApi.removeTopicFile(subj.subjectCode, topic.topicCode);
          onBanner('success', 'PDF removed and slot cleared.');
          load();
          onChanged();
        } finally {
          setUploadingSlotCode(null);
        }
      },
    });
  };

  const handleCustomTopicSubmit = async (e) => {
    e.preventDefault();
    if (!activeSubject || !customTopicForm.title.trim() || !customTopicForm.file) {
      onBanner('error', 'Please enter a topic title and select a PDF file.');
      return;
    }
    setSavingCustom(true);
    try {
      await uploadPdfToSlot({
        subjectCode: activeSubject.subjectCode,
        title: customTopicForm.title.trim(),
        targetYear: customTopicForm.targetYear,
        file: customTopicForm.file,
        isCustom: true,
      });
      onBanner('success', `Custom topic "${customTopicForm.title.trim()}" added & uploaded.`);
      setCustomTopicForm({ title: '', targetYear: 'All Years', file: null });
      setShowCustomForm(false);
      load();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSavingCustom(false);
    }
  };

  const handleConfirmClearSubject = async () => {
    if (!clearTargetSubj) return;
    setClearingSubj(true);
    try {
      await learningApi.clearSubjectFiles(clearTargetSubj.subjectCode);
      onBanner('success', `Cleared all uploaded PDFs for ${clearTargetSubj.subjectName}.`);
      setClearTargetSubj(null);
      load();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setClearingSubj(false);
    }
  };

  const setF = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  // Separate master syllabus from general study notes
  const syllabusList = resources.filter(r => r.isMasterSyllabus || r.resourceType === 'syllabus' || r.subjectCode === 'SYLLABUS');

  const activeFilterCount =
    (yearFilter !== 'All' ? 1 : 0) +
    (categoryFilter !== 'All' ? 1 : 0) +
    (subjectFilter !== 'All' ? 1 : 0);

  const narrowedSubjectOptions =
    categoryFilter === 'Common'
      ? NCC_COMMON_SUBJECTS
      : categoryFilter === 'Specialised'
      ? NCC_SPECIALISED_SUBJECTS
      : ALL_NCC_SUBJECTS;

  // Find syllabus for specific slots
  const bCertSyllabus = syllabusList.find(r => r.targetCert === 'B' || r.targetYear === '2');
  const cCertSyllabus = syllabusList.find(r => r.targetCert === 'C' || r.targetYear === '3');
  const firstYearSyllabus = syllabusList.find(r => r.targetYear === '1');

  return (
    <div>
      {/* ── 1. Master Syllabus Pinned Section (3 Dedicated Slots) ─────────── */}
      <div className="master-syllabus-section">
        <div className="master-syllabus-header">
          <div className="master-syllabus-title-wrap">
            <span className="master-syllabus-badge">Army Wing Curriculum</span>
            <div>
              <h3 className="master-syllabus-heading">Official DG NCC Syllabus</h3>
              <p className="master-syllabus-subtitle">
                Official syllabus breakdown for 3 Assam Bn NCC (SD) & 62 Assam Girls Bn NCC (SW).
              </p>
            </div>
          </div>
        </div>

        <div className="syllabus-cards-container">
          {/* Slot 1: 1st Year Induction */}
          {firstYearSyllabus ? (
            <div className="syllabus-pinned-card">
              <div className="syllabus-pinned-header">
                <span className="syllabus-file-icon">📜</span>
                <div className="syllabus-card-content">
                  <div className="syllabus-card-tag">1st Year Cadets</div>
                  <h4 className="syllabus-card-title">{firstYearSyllabus.title}</h4>
                  <div className="syllabus-card-meta">
                    <span className="badge badge-navy">Basic Induction</span>
                    <span>{formatBytes(firstYearSyllabus.fileSize)}</span>
                    <span>⬇ {firstYearSyllabus.downloadCount || 0} downloads</span>
                  </div>
                </div>
              </div>
              <div className="syllabus-card-actions">
                <a href={firstYearSyllabus.fileUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ padding: '5px 10px', fontSize: '0.8rem' }}>
                  👁 View PDF
                </a>
                <a href={firstYearSyllabus.fileUrl} download={firstYearSyllabus.fileName || '1st_year_syllabus.pdf'} className="btn-icon" style={{ padding: '5px 10px', fontSize: '0.8rem' }}>
                  ⬇ Download
                </a>
                <button className="btn-icon" style={{ padding: '5px 10px', fontSize: '0.8rem' }} onClick={() => openSyllabusModal('all', '1', '1st Year Induction')}>
                  🔄 Replace
                </button>
                <button className="btn-danger" style={{ marginLeft: 'auto', padding: '5px 10px', fontSize: '0.8rem' }} onClick={() => handleDelete(firstYearSyllabus._id, firstYearSyllabus.title)}>
                  🗑 Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="syllabus-card-empty" onClick={() => openSyllabusModal('all', '1', '1st Year Induction')}>
              <span style={{ fontSize: '1.8rem' }}>📄</span>
              <div className="empty-syllabus-label">1st Year (Induction) Syllabus</div>
              <div className="empty-syllabus-sub">Basic drill, weapon safety & common subjects</div>
              <button className="btn-secondary" style={{ fontSize: '0.78rem', padding: '6px 14px' }}>
                + Upload 1st Year Syllabus
              </button>
            </div>
          )}

          {/* Slot 2: B-Certificate (2nd Year) */}
          {bCertSyllabus ? (
            <div className="syllabus-pinned-card">
              <div className="syllabus-pinned-header">
                <span className="syllabus-file-icon">📜</span>
                <div className="syllabus-card-content">
                  <div className="syllabus-card-tag">2nd Year Cadets</div>
                  <h4 className="syllabus-card-title">{bCertSyllabus.title}</h4>
                  <div className="syllabus-card-meta">
                    <span className="badge badge-blue">B-Certificate Exam</span>
                    <span>{formatBytes(bCertSyllabus.fileSize)}</span>
                    <span>⬇ {bCertSyllabus.downloadCount || 0} downloads</span>
                  </div>
                </div>
              </div>
              <div className="syllabus-card-actions">
                <a href={bCertSyllabus.fileUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ padding: '5px 10px', fontSize: '0.8rem' }}>
                  👁 View PDF
                </a>
                <a href={bCertSyllabus.fileUrl} download={bCertSyllabus.fileName || 'b_cert_syllabus.pdf'} className="btn-icon" style={{ padding: '5px 10px', fontSize: '0.8rem' }}>
                  ⬇ Download
                </a>
                <button className="btn-icon" style={{ padding: '5px 10px', fontSize: '0.8rem' }} onClick={() => openSyllabusModal('B', '2', 'B-Certificate (2nd Year)')}>
                  🔄 Replace
                </button>
                <button className="btn-danger" style={{ marginLeft: 'auto', padding: '5px 10px', fontSize: '0.8rem' }} onClick={() => handleDelete(bCertSyllabus._id, bCertSyllabus.title)}>
                  🗑 Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="syllabus-card-empty" onClick={() => openSyllabusModal('B', '2', 'B-Certificate (2nd Year)')}>
              <span style={{ fontSize: '1.8rem' }}>📄</span>
              <div className="empty-syllabus-label">B-Certificate (2nd Year) Syllabus</div>
              <div className="empty-syllabus-sub">Common & Specialised Army Wing board syllabus</div>
              <button className="btn-secondary" style={{ fontSize: '0.78rem', padding: '6px 14px' }}>
                + Upload B-Cert Syllabus
              </button>
            </div>
          )}

          {/* Slot 3: C-Certificate (3rd Year) */}
          {cCertSyllabus ? (
            <div className="syllabus-pinned-card">
              <div className="syllabus-pinned-header">
                <span className="syllabus-file-icon">📜</span>
                <div className="syllabus-card-content">
                  <div className="syllabus-card-tag">3rd Year Cadets</div>
                  <h4 className="syllabus-card-title">{cCertSyllabus.title}</h4>
                  <div className="syllabus-card-meta">
                    <span className="badge badge-purple">C-Certificate Exam</span>
                    <span>{formatBytes(cCertSyllabus.fileSize)}</span>
                    <span>⬇ {cCertSyllabus.downloadCount || 0} downloads</span>
                  </div>
                </div>
              </div>
              <div className="syllabus-card-actions">
                <a href={cCertSyllabus.fileUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ padding: '5px 10px', fontSize: '0.8rem' }}>
                  👁 View PDF
                </a>
                <a href={cCertSyllabus.fileUrl} download={cCertSyllabus.fileName || 'c_cert_syllabus.pdf'} className="btn-icon" style={{ padding: '5px 10px', fontSize: '0.8rem' }}>
                  ⬇ Download
                </a>
                <button className="btn-icon" style={{ padding: '5px 10px', fontSize: '0.8rem' }} onClick={() => openSyllabusModal('C', '3', 'C-Certificate (3rd Year)')}>
                  🔄 Replace
                </button>
                <button className="btn-danger" style={{ marginLeft: 'auto', padding: '5px 10px', fontSize: '0.8rem' }} onClick={() => handleDelete(cCertSyllabus._id, cCertSyllabus.title)}>
                  🗑 Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="syllabus-card-empty" onClick={() => openSyllabusModal('C', '3', 'C-Certificate (3rd Year)')}>
              <span style={{ fontSize: '1.8rem' }}>📄</span>
              <div className="empty-syllabus-label">C-Certificate (3rd Year) Syllabus</div>
              <div className="empty-syllabus-sub">Graduation exam curriculum & direct SSB marks breakdown</div>
              <button className="btn-secondary" style={{ fontSize: '0.78rem', padding: '6px 14px' }}>
                + Upload C-Cert Syllabus
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── 2. 19-Subject Curriculum Repository Table + Filter Popover ───── */}
      <div className="tab-section-header" style={{ marginTop: 10 }}>
        <div>
          <h3 className="tab-section-title">Subject Study Materials (19 DG NCC Subjects)</h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Shared across 3 Assam Bn &amp; 62 Assam Bn. Manage topic-wise PDFs or generate Sarthi AI MCQs directly from uploaded notes.
          </p>
        </div>

        <div className="syl-filter-controls" ref={filterRef}>
          <button
            type="button"
            className={`qbank-filter-icon-btn${activeFilterCount > 0 ? ' active' : ''}`}
            onClick={() => setFilterOpen((prev) => !prev)}
            aria-expanded={filterOpen}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          {yearFilter !== 'All' && (
            <button type="button" className="syl-filter-chip" onClick={() => setYearFilter('All')}>
              {yearFilter} <span>×</span>
            </button>
          )}
          {categoryFilter !== 'All' && (
            <button
              type="button"
              className="syl-filter-chip"
              onClick={() => { setCategoryFilter('All'); setSubjectFilter('All'); }}>
              {categoryFilter} <span>×</span>
            </button>
          )}
          {subjectFilter !== 'All' && (
            <button type="button" className="syl-filter-chip" onClick={() => setSubjectFilter('All')}>
              {ALL_NCC_SUBJECTS.find((s) => s.code === subjectFilter)?.name || subjectFilter} <span>×</span>
            </button>
          )}

          {filterOpen && (
            <div className="syl-filter-popover">
              <div className="syl-filter-field">
                <label className="form-label">Year / Certificate</label>
                <select className="form-select" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
                  <option value="All">All Years</option>
                  <option value="1st Year">1st Year</option>
                  <option value="2nd Year">2nd Year (B-Cert)</option>
                  <option value="3rd Year">3rd Year (C-Cert)</option>
                </select>
              </div>
              <div className="syl-filter-field">
                <label className="form-label">Category</label>
                <select
                  className="form-select"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setSubjectFilter('All');
                  }}>
                  <option value="All">All (Common &amp; Specialised)</option>
                  <option value="Common">Common Subjects (13)</option>
                  <option value="Specialised">Specialised Army Wing (6)</option>
                </select>
              </div>
              <div className="syl-filter-field">
                <label className="form-label">Subject</label>
                <select className="form-select" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
                  <option value="All">All Subjects</option>
                  {narrowedSubjectOptions.map((s) => (
                    <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </div>
              <div className="syl-filter-popover-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                  onClick={() => {
                    setYearFilter('All');
                    setCategoryFilter('All');
                    setSubjectFilter('All');
                  }}>
                  Reset
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '5px 12px', fontSize: '0.78rem' }}
                  onClick={() => setFilterOpen(false)}>
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 19-Subject Table */}
      {loading ? (
        <div className="loading-row"><Spinner /> Loading 19 NCC curriculum subjects…</div>
      ) : (
        <div className="qbank-table-wrap">
          <table className="qbank-table syl-subjects-table">
            <thead>
              <tr>
                <th style={{ width: 60 }}>Sno.</th>
                <th>Subject</th>
                <th style={{ width: 170 }}>Document</th>
                <th style={{ width: 220, textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {syllabusSubjects.map((subj) => {
                const hasFiles = subj.uploadedCount > 0;
                return (
                  <tr key={subj.subjectCode}>
                    <td style={{ color: '#64748b', fontWeight: 700 }}>{subj.order}</td>
                    <td>
                      <div className="syl-subj-name">{subj.subjectName}</div>
                      <div className="syl-subj-meta">
                        <span className="syl-code-tag">{subj.subjectCode}</span>
                        <span>• {subj.category}</span>
                      </div>
                    </td>
                    <td>
                      {hasFiles && subj.primaryFileUrl ? (
                        <a
                          href={subj.primaryFileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="syl-doc-pill has-files"
                          title="Preview primary PDF">
                          📄 {subj.uploadedCount} / {subj.totalTopics} PDF{subj.uploadedCount !== 1 ? 's' : ''}
                        </a>
                      ) : (
                        <span className="syl-doc-pill empty-files">
                          0 / {subj.totalTopics} PDFs
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="syl-action-cell">
                        <button
                          type="button"
                          className="btn-secondary syl-action-btn"
                          onClick={() => {
                            setActiveSubjectCode(subj.subjectCode);
                            setShowCustomForm(false);
                          }}
                          title="Manage topic PDFs">
                          📂 Manage
                        </button>
                        <button
                          type="button"
                          className="btn-icon-plain"
                          disabled={!hasFiles}
                          onClick={() => setClearTargetSubj(subj)}
                          title={hasFiles ? 'Clear uploaded PDFs for this subject' : 'No files to clear'}
                          aria-label="Clear subject files">
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── 3. Right-Hand Slide-Over Drawer (Topic Slots) ────────────────── */}
      {activeSubject && (
        <div className="syl-drawer-backdrop" onClick={() => setActiveSubjectCode(null)}>
          <aside className="syl-drawer-panel" onClick={(e) => e.stopPropagation()} aria-label="Manage Subject Topics">
            <div className="syl-drawer-header">
              <div>
                <div className="syl-drawer-eyebrow">
                  {activeSubject.subjectCode} • {activeSubject.category} Subject • Shared (3AB &amp; 62AB)
                </div>
                <h3 className="syl-drawer-title">{activeSubject.subjectName}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setActiveSubjectCode(null)}>✕</button>
            </div>

            <div className="syl-drawer-body">
              <div className="syl-drawer-stats">
                <span>Uploaded: <strong>{activeSubject.uploadedCount} / {activeSubject.totalTopics}</strong> topic slots</span>
                <span>Max: 5 MB/topic • 10 MB handbook (PDF)</span>
              </div>

              <div className="syl-topic-list">
                {(activeSubject.topics || []).map((topic) => {
                  const isBusy = uploadingSlotCode === topic.topicCode;
                  return (
                    <div key={topic.topicCode} className={`syl-topic-slot${topic.r2Key ? ' uploaded' : ''}`}>
                      <div className="syl-topic-top">
                        <div>
                          <div className="syl-topic-title">{topic.title}</div>
                          <div className="syl-topic-badges">
                            <span className="badge badge-blue">{topic.targetYear}</span>
                            {topic.isCustom && <span className="badge badge-gold">Custom</span>}
                            {topic.r2Key && topic.fileSizeKB > 0 && (
                              <span className="syl-topic-size">{topic.fileSizeKB} KB</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="syl-topic-actions">
                        {isBusy ? (
                          <span className="syl-slot-busy"><Spinner sm /> Processing…</span>
                        ) : topic.r2Key ? (
                          <>
                            <a
                              href={topic.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-secondary syl-slot-btn">
                              👁 Preview
                            </a>
                            <label className="btn-secondary syl-slot-btn" style={{ cursor: 'pointer' }}>
                              🔄 Replace
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  handleSlotFilePick(activeSubject, topic, f);
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              className="btn-danger syl-slot-btn"
                              onClick={() => handleRemoveTopicFile(activeSubject, topic)}>
                              🗑 Remove
                            </button>
                          </>
                        ) : (
                          <label className="btn-primary syl-slot-btn" style={{ cursor: 'pointer' }}>
                            ⬆ Upload PDF
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              style={{ display: 'none' }}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                handleSlotFilePick(activeSubject, topic, f);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* + Add Custom Topic */}
              <div className="syl-custom-topic-box">
                {!showCustomForm ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ width: '100%' }}
                    onClick={() => setShowCustomForm(true)}>
                    + Add Custom Topic
                  </button>
                ) : (
                  <form onSubmit={handleCustomTopicSubmit} className="syl-custom-form">
                    <div className="form-group">
                      <label className="form-label">Custom Topic / Handbook Title *</label>
                      <input
                        className="form-input"
                        required
                        value={customTopicForm.title}
                        onChange={(e) => setCustomTopicForm((p) => ({ ...p, title: e.target.value }))}
                        placeholder="e.g. Complete Subject Reference Handbook"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Target Year</label>
                      <select
                        className="form-select"
                        value={customTopicForm.targetYear}
                        onChange={(e) => setCustomTopicForm((p) => ({ ...p, targetYear: e.target.value }))}>
                        <option value="All Years">All Years (Full Handbook, up to 10 MB)</option>
                        <option value="1st Year">1st Year</option>
                        <option value="2nd Year">2nd Year</option>
                        <option value="3rd Year">3rd Year</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">PDF File *</label>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={(e) => setCustomTopicForm((p) => ({ ...p, file: e.target.files?.[0] || null }))}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button type="button" className="btn-secondary" onClick={() => setShowCustomForm(false)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn-primary" disabled={savingCustom}>
                        {savingCustom ? 'Uploading…' : 'Upload & Save Topic'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ── 4. Clear Subject Confirmation Modal ──────────────────────────── */}
      {clearTargetSubj && (
        <Modal title="Clear Uploaded Study Materials?" onClose={() => setClearTargetSubj(null)}>
          <p style={{ fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
            This will permanently delete all <strong>{clearTargetSubj.uploadedCount}</strong> uploaded PDF(s) for{' '}
            <strong>{clearTargetSubj.subjectName}</strong> from Cloudflare R2 and reset its topic slots.
            The subject row and pre-seeded curriculum topics will remain intact.
          </p>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={() => setClearTargetSubj(null)} disabled={clearingSubj}>
              Cancel
            </button>
            <button type="button" className="btn-danger" onClick={handleConfirmClearSubject} disabled={clearingSubj}>
              {clearingSubj ? 'Clearing…' : 'Confirm Clear PDFs'}
            </button>
          </div>
        </Modal>
      )}

      {confirmAction && (
        <Modal title={confirmAction.title} onClose={() => setConfirmAction(null)}>
          <p style={{ fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
            {confirmAction.message}
          </p>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" disabled={confirmBusy} onClick={() => setConfirmAction(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={confirmBusy}
              onClick={async () => {
                setConfirmBusy(true);
                try {
                  await confirmAction.onConfirm();
                  setConfirmAction(null);
                } catch (err) {
                  onBanner('error', err.message);
                } finally {
                  setConfirmBusy(false);
                }
              }}
            >
              {confirmBusy ? 'Removing…' : confirmAction.label}
            </button>
          </div>
        </Modal>
      )}

      {/* ── 5. Master Syllabus Upload Modal ──────────────────────────────── */}
      {showUploadModal && (
        <Modal
          title={`📜 Upload ${syllabusTargetInfo.label} Syllabus`}
          onClose={() => setShowUploadModal(false)}>
          <form onSubmit={handleUploadSubmit}>
            <div>
              <div style={{
                background: '#f8fafc',
                border: '1.5px solid #cbd5e1',
                borderLeft: '4px solid var(--navy, #1a237e)',
                borderRadius: '8px',
                padding: '12px 16px',
                marginBottom: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px'
              }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--navy, #1a237e)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Target Army Wing Cadets
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                    {syllabusTargetInfo.label}
                  </div>
                </div>
                <span className="badge badge-navy">Official DG NCC Curriculum</span>
              </div>

              <div className="form-group full-width" style={{ marginBottom: 16 }}>
                <label className="form-label">Syllabus Document Title *</label>
                <input
                  className="form-input"
                  required
                  value={form.title}
                  onChange={e => setF('title', e.target.value)}
                  placeholder="e.g. DG NCC B-Certificate Army Wing Revised Syllabus 2026-2027"
                />
              </div>

              <div className="form-group full-width">
                <label className="form-label">Syllabus PDF File *</label>
                <div className="upload-mode-toggle" style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    className={`upload-mode-btn${uploadMode === 'file' ? ' active' : ''}`}
                    onClick={() => setUploadMode('file')}>
                    📁 Upload PDF from Computer
                  </button>
                  <button
                    type="button"
                    className={`upload-mode-btn${uploadMode === 'url' ? ' active' : ''}`}
                    onClick={() => setUploadMode('url')}>
                    🔗 Or Provide Google Drive / Web Link
                  </button>
                </div>

                {uploadMode === 'file' ? (
                  <div>
                    {selectedFile ? (
                      <div className="file-selected-box">
                        <div className="file-selected-left">
                          <span className="file-selected-icon">📄</span>
                          <div>
                            <div className="file-selected-name">{selectedFile.name}</div>
                            <div className="file-selected-size">
                              Size: {formatBytes(selectedFile.size)} • Ready to publish
                            </div>
                          </div>
                        </div>
                        <button type="button" className="btn-remove-file" onClick={() => setSelectedFile(null)}>
                          ✕ Change File
                        </button>
                      </div>
                    ) : (
                      <label className="file-dropzone">
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx"
                          style={{ display: 'none' }}
                          onChange={handleFileChange}
                        />
                        <span className="file-dropzone-icon">📤</span>
                        <div className="file-dropzone-text">Click here to browse Syllabus PDF from your computer</div>
                        <div className="file-dropzone-sub">Supported format: PDF up to 25 MB</div>
                      </label>
                    )}
                  </div>
                ) : (
                  <input
                    className="form-input"
                    type="url"
                    required={uploadMode === 'url'}
                    value={form.fileUrl}
                    onChange={e => setF('fileUrl', e.target.value)}
                    placeholder="https://drive.google.com/file/... or https://..."
                  />
                )}
              </div>
            </div>

            <div className="modal-footer" style={{ marginTop: 20 }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={saving || uploadingFile}
                onClick={() => setShowUploadModal(false)}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={saving || uploadingFile}>
                {uploadingFile ? (
                  <><Spinner sm /> Uploading file to storage…</>
                ) : saving ? (
                  <><Spinner sm /> Saving…</>
                ) : (
                  'Publish Official Syllabus'
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 2 — Question Bank
// ═══════════════════════════════════════════════════════════════════════════════
const EMPTY_Q_FORM = {
  questionText: '', optionA: '', optionB: '', optionC: '', optionD: '',
  correctAnswer: 'A', explanation: '', subject: NCC_SUBJECTS[0],
  difficulty: 'Medium', marks: 1, targetCert: 'All',
};

function parseQuestionsCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
  const questions = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || line.split(',');
    const cleanValues = values.map(v => v.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
    const qObj = {};
    headers.forEach((h, idx) => {
      qObj[h] = cleanValues[idx] || '';
    });
    if (qObj.questionText && (qObj.optionA || qObj.options)) {
      questions.push(qObj);
    }
  }
  return questions;
}

function QuestionBankTab({ onBanner, onChanged = () => {} }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('All');
  const [filterDiff, setFilterDiff] = useState('All');
  const [qPage, setQPage] = useState(1);
  const [deleteTargetQ, setDeleteTargetQ] = useState(null);
  const [deletingQ, setDeletingQ] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [diffFilterOpen, setDiffFilterOpen] = useState(false);
  const toolsRef = useRef(null);
  const diffFilterRef = useRef(null);
  const [editQ, setEditQ] = useState(null);

  useEffect(() => {
    if (!toolsOpen && !diffFilterOpen) return undefined;
    const handleOutside = (e) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target)) {
        setToolsOpen(false);
      }
      if (diffFilterRef.current && !diffFilterRef.current.contains(e.target)) {
        setDiffFilterOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setToolsOpen(false);
        setDiffFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [toolsOpen, diffFilterOpen]);
  const [form, setForm] = useState(EMPTY_Q_FORM);
  const [saving, setSaving] = useState(false);

  // Bulk Import state
  const [bulkFormat, setBulkFormat] = useState('json'); // 'json' | 'csv'
  const [bulkInput, setBulkInput] = useState('');
  const [bulkFile, setBulkFile] = useState(null);
  const [importing, setImporting] = useState(false);

  // AI generator state (Preview -> Save to Bank)
  const [syllabusSubjects, setSyllabusSubjects] = useState([]);
  const [aiForm, setAiForm] = useState({
    subjectCode: 'N',
    targetYear: 'all',
    cert: 'All',
    difficulty: 'mixed',
    count: 5,
    focusNote: '',
  });
  const [aiTopicCodes, setAiTopicCodes] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResults, setAiResults] = useState([]);
  const [aiSelectedIdx, setAiSelectedIdx] = useState([]);
  const [aiSavingBank, setAiSavingBank] = useState(false);

  // Redundancy Summary Modal state
  const [showRedundancy, setShowRedundancy] = useState(false);
  const [redundancyLoading, setRedundancyLoading] = useState(false);
  const [redundancyData, setRedundancyData] = useState({ totalScanned: 0, redundantPairsCount: 0, pairs: [] });

  const openAIModal = async () => {
    setAiResults([]);
    setAiSelectedIdx([]);
    setShowAI(true);
    try {
      const sylRes = await learningApi.getSyllabusSubjects();
      const list = Array.isArray(sylRes) ? sylRes : sylRes.data || [];
      setSyllabusSubjects(list);
      const currentSubj = list.find((s) => s.subjectCode === aiForm.subjectCode) || list[0];
      if (currentSubj) {
        const uploaded = (currentSubj.topics || []).filter((t) => Boolean(t.r2Key)).map((t) => t.topicCode);
        setAiForm((p) => ({ ...p, subjectCode: currentSubj.subjectCode }));
        setAiTopicCodes(uploaded);
      }
    } catch {
      // non-critical
    }
  };

  const openRedundancyModal = async () => {
    setShowRedundancy(true);
    setRedundancyLoading(true);
    try {
      const res = await learningApi.checkQuestionRedundancy(filterSubject !== 'All' ? filterSubject : 'all');
      setRedundancyData(res.data || res);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setRedundancyLoading(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await learningApi.getQuestions({
        subjectCode: filterSubject !== 'All' ? filterSubject : undefined,
        difficulty: filterDiff !== 'All' ? filterDiff.toLowerCase() : undefined,
        search: search.trim() || undefined,
        limit: 500,
      });
      setQuestions(safeArray(data, 'questions'));
    } catch (err) { onBanner('error', err.message); }
    finally { setLoading(false); }
  }, [filterSubject, filterDiff, search, onBanner]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setQPage(1); }, [filterSubject, filterDiff, search]);

  const pagedQuestions = useMemo(() => {
    const start = (qPage - 1) * PAGE_SIZE;
    return questions.slice(start, start + PAGE_SIZE);
  }, [questions, qPage]);

  const openEdit = (q) => {
    setEditQ(q);
    const opts = Array.isArray(q.options)
      ? {
        optionA: q.options.find(o => o.id === 'A')?.text || '',
        optionB: q.options.find(o => o.id === 'B')?.text || '',
        optionC: q.options.find(o => o.id === 'C')?.text || '',
        optionD: q.options.find(o => o.id === 'D')?.text || '',
      }
      : {
        optionA: q.options?.A || '',
        optionB: q.options?.B || '',
        optionC: q.options?.C || '',
        optionD: q.options?.D || '',
      };

    setForm({
      questionText: q.questionText || '',
      ...opts,
      correctAnswer: q.correctOption || q.correctAnswer || 'A',
      explanation: q.explanation || '',
      subject: q.subjectName || q.subject || NCC_SUBJECTS[0],
      difficulty: q.difficulty ? q.difficulty.charAt(0).toUpperCase() + q.difficulty.slice(1) : 'Medium',
      marks: q.marks || 1,
      targetCert: q.targetCert || 'All',
    });
    setShowManual(true);
  };

  const handleDelete = (q) => {
    setDeleteTargetQ({
      _id: q._id,
      label: q.questionText || 'this question',
      fromRedundancy: false,
    });
  };

  const handleConfirmDeleteQ = async () => {
    if (!deleteTargetQ) return;
    setDeletingQ(true);
    try {
      await learningApi.deleteQuestion(deleteTargetQ._id);
      onBanner('success', 'Question deleted.');
      const refreshRedundancy = deleteTargetQ.fromRedundancy;
      setDeleteTargetQ(null);
      load();
      onChanged();
      if (refreshRedundancy) openRedundancyModal();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setDeletingQ(false);
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      questionText: form.questionText,
      options: [
        { id: 'A', text: form.optionA },
        { id: 'B', text: form.optionB },
        ...(form.optionC ? [{ id: 'C', text: form.optionC }] : []),
        ...(form.optionD ? [{ id: 'D', text: form.optionD }] : []),
      ],
      correctOption: form.correctAnswer,
      explanation: form.explanation,
      subjectName: form.subject,
      subjectCode: ALL_NCC_SUBJECTS.find(s => s.name === form.subject)?.code || 'N',
      difficulty: form.difficulty.toLowerCase(),
      marks: Number(form.marks),
      targetCert: form.targetCert,
    };
    try {
      if (editQ) {
        await learningApi.updateQuestion(editQ._id, payload);
        onBanner('success', 'Question updated!');
      } else {
        await learningApi.createQuestion(payload);
        onBanner('success', 'Question added to bank!');
      }
      setShowManual(false);
      setEditQ(null);
      setForm(EMPTY_Q_FORM);
      load();
      onChanged();
    } catch (err) { onBanner('error', err.message); }
    finally { setSaving(false); }
  };

  const handleGenerate = async () => {
    setAiLoading(true);
    setAiResults([]);
    setAiSelectedIdx([]);
    try {
      const res = await learningApi.generateAIQuestions({
        subjectCode: aiForm.subjectCode,
        topicCodes: aiTopicCodes,
        targetYear: aiForm.targetYear,
        targetCert: aiForm.cert === 'All' ? 'both' : aiForm.cert,
        difficulty: aiForm.difficulty,
        count: aiForm.count,
        focusNote: aiForm.focusNote,
        saveToBank: false,
      });
      const payload = res.data || res;
      const generatedList = Array.isArray(payload) ? payload : payload.questions || [];
      setAiResults(generatedList);
      setAiSelectedIdx(
        generatedList.map((q, idx) => (!q.isRedundant ? idx : -1)).filter((idx) => idx >= 0)
      );
      onBanner('success', res.message || `Drafted ${generatedList.length} MCQs for preview.`);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveAiDraftsToBank = async () => {
    const selected = aiResults.filter((_, idx) => aiSelectedIdx.includes(idx));
    if (selected.length === 0) {
      onBanner('error', 'Select at least 1 drafted question to save.');
      return;
    }
    setAiSavingBank(true);
    try {
      await learningApi.bulkCreateQuestions(selected);
      onBanner('success', `Saved ${selected.length} drafted MCQ(s) to Question Bank!`);
      setShowAI(false);
      setAiResults([]);
      setAiSelectedIdx([]);
      load();
      onChanged();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setAiSavingBank(false);
    }
  };

  // Sample templates download
  const downloadSampleJSON = () => {
    const sample = [
      {
        questionText: 'What is the normal rate of fire of 7.62mm SLR?',
        optionA: '10 rounds/min',
        optionB: '20 rounds/min',
        optionC: '30 rounds/min',
        optionD: '60 rounds/min',
        correctAnswer: 'B',
        subject: 'Weapon Training',
        difficulty: 'Medium',
        marks: 1,
        explanation: 'Normal rate of fire is 20 rounds per minute, rapid rate is 60 rounds per minute.',
      },
      {
        questionText: "What are the standard dimensions of Service Protractor Mark IV 'A'?",
        optionA: '4 inches × 1 inch',
        optionB: '5 inches × 1.5 inches',
        optionC: '6 inches × 2 inches',
        optionD: '8 inches × 3 inches',
        correctAnswer: 'C',
        subject: 'Map Reading',
        difficulty: 'Medium',
        marks: 1,
        explanation: "Standard military Service Protractor Mark IV 'A' measures 6 inches by 2 inches.",
      },
    ];
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ncc_questions_sample.json';
    a.click();
  };

  const downloadSampleCSV = () => {
    const csvContent = 'questionText,optionA,optionB,optionC,optionD,correctAnswer,subject,difficulty,marks,explanation\n' +
      '"What is the normal rate of fire of 7.62mm SLR?","10 rounds/min","20 rounds/min","30 rounds/min","60 rounds/min","B","Weapon Training","Medium",1,"Normal rate is 20 rds/min."\n' +
      '"What are the dimensions of Service Protractor Mark IV \'A\'?","4x1 in","5x1.5 in","6x2 in","8x3 in","C","Map Reading","Medium",1,"Measures 6 inches by 2 inches."';
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ncc_questions_sample.csv';
    a.click();
  };

  const handleBulkFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      setBulkInput(event.target.result || '');
    };
    reader.readAsText(file);
  };

  const handleBulkSubmit = async () => {
    if (!bulkInput.trim()) {
      onBanner('error', 'Please upload a file or paste question data.');
      return;
    }

    setImporting(true);
    try {
      let parsed = [];
      if (bulkFormat === 'json') {
        parsed = JSON.parse(bulkInput.trim());
        if (!Array.isArray(parsed)) {
          throw new Error('JSON data must be an array of question objects.');
        }
      } else {
        parsed = parseQuestionsCSV(bulkInput.trim());
        if (parsed.length === 0) {
          throw new Error('Could not parse any valid questions from CSV data. Check columns format.');
        }
      }

      const res = await learningApi.bulkCreateQuestions(parsed);
      const count = res.data?.createdCount || res.createdCount || parsed.length;
      onBanner('success', `Imported ${count} questions into the bank successfully!`);
      setShowBulk(false);
      setBulkInput('');
      setBulkFile(null);
      load();
      onChanged();
    } catch (err) {
      onBanner('error', err.message || 'Bulk import failed. Please verify syntax.');
    } finally {
      setImporting(false);
    }
  };

  const setF = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  return (
    <div>
      {/* Toolbar */}
      <div className="tab-section-header">
        <div className="tab-toolbar qbank-toolbar" style={{ marginBottom: 0, flex: 1, flexWrap: 'wrap' }}>
          <input className="search-input qbank-search-input" placeholder="🔍 Search questions…" value={search}
            onChange={e => setSearch(e.target.value)} />
          <select className="filter-select qbank-subject-select" value={filterSubject}
            onChange={e => setFilterSubject(e.target.value)}>
            <option value="All">All Subjects</option>
            <optgroup label="Part I: Common Subjects">
              {NCC_COMMON_SUBJECTS.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
            </optgroup>
            <optgroup label="Part II: Specialised Army Wing">
              {NCC_SPECIALISED_SUBJECTS.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
            </optgroup>
          </select>

          <div className="qbank-filter-wrap" ref={diffFilterRef}>
            <button
              type="button"
              className={`qbank-filter-icon-btn${filterDiff !== 'All' ? ' active' : ''}`}
              onClick={() => setDiffFilterOpen((prev) => !prev)}
              title="Filter by Difficulty"
              aria-expanded={diffFilterOpen}
              aria-label="Filter by Difficulty"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
              <span>{filterDiff === 'All' ? 'Filter' : filterDiff}</span>
            </button>

            {diffFilterOpen && (
              <div className="qbank-filter-menu" role="menu">
                {['All', ...DIFFICULTIES].map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="menuitem"
                    className={`qbank-filter-option${filterDiff === d ? ' active' : ''}`}
                    onClick={() => {
                      setFilterDiff(d);
                      setDiffFilterOpen(false);
                    }}
                  >
                    <span>{d === 'All' ? 'All Difficulties' : d}</span>
                    {filterDiff === d && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="qbank-tools-wrap" ref={toolsRef}>
          <button
            type="button"
            className="btn-primary qbank-tools-btn"
            onClick={() => setToolsOpen((prev) => !prev)}
            aria-expanded={toolsOpen}
          >
            Tools <span className="qbank-tools-caret" aria-hidden="true">▾</span>
          </button>

          {toolsOpen && (
            <div className="qbank-tools-menu" role="menu">
              <button
                type="button"
                className="qbank-tools-item"
                role="menuitem"
                onClick={() => {
                  setToolsOpen(false);
                  setEditQ(null);
                  setForm(EMPTY_Q_FORM);
                  setShowManual(true);
                }}
              >
                <span>Add Single MCQ</span>
              </button>
              <button
                type="button"
                className="qbank-tools-item"
                role="menuitem"
                onClick={() => {
                  setToolsOpen(false);
                  setShowBulk(true);
                }}
              >
                <span>Bulk Import (CSV / JSON)</span>
              </button>
              <button
                type="button"
                className="qbank-tools-item ai-item"
                role="menuitem"
                onClick={() => {
                  setToolsOpen(false);
                  openAIModal();
                }}
              >
                <span>Draft via Sarthi AI</span>
              </button>
              <button
                type="button"
                className="qbank-tools-item"
                role="menuitem"
                onClick={() => {
                  setToolsOpen(false);
                  openRedundancyModal();
                }}
              >
                <span>Check Redundancy</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="loading-row"><Spinner /> Loading questions…</div>
      ) : questions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🎯</div>
          <div className="empty-state-text">
            {filterSubject !== 'All' || filterDiff !== 'All' || search.trim()
              ? `No questions found${filterSubject !== 'All' ? ` for ${ALL_NCC_SUBJECTS.find(s => s.code === filterSubject)?.name || filterSubject}` : ''}${filterDiff !== 'All' ? ` (${filterDiff})` : ''}. Use Tools to add or draft via Sarthi AI.`
              : 'No questions yet in bank. Use Tools to add, import, or draft via Sarthi AI.'}
          </div>
        </div>
      ) : (
        <div style={flatTableWrapStyle}>
          <div style={{ overflowX: 'auto' }}>
            <table className="qbank-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: 52 }}>#</th>
                  <th>Question</th>
                  <th style={{ width: 72 }}>Ans</th>
                  <th style={{ width: 110 }}>Difficulty</th>
                  <th style={{ width: 72 }}>Marks</th>
                  <th style={{ width: 96, textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedQuestions.map((q, i) => {
                  const diffLabel = q.difficulty
                    ? q.difficulty.charAt(0).toUpperCase() + q.difficulty.slice(1).toLowerCase()
                    : 'Medium';
                  return (
                    <tr key={q._id}>
                      <td style={{ color: '#94a3b8', fontSize: '0.8rem' }}>{(qPage - 1) * PAGE_SIZE + i + 1}</td>
                      <td>
                        <div className="q-preview">{q.questionText}</div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
                          {q.subjectName || q.subjectCode || 'NCC'}
                        </div>
                      </td>
                      <td><span className="badge badge-green">{q.correctOption || q.correctAnswer}</span></td>
                      <td>{difficultyBadge(diffLabel)}</td>
                      <td style={{ fontWeight: 700 }}>{q.marks || 1}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          style={iconBtnStyle}
                          onClick={() => openEdit(q)}
                          title="Edit Question"
                          aria-label="Edit Question"
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          style={{ ...iconBtnStyle, color: '#dc2626' }}
                          onClick={() => handleDelete(q)}
                          title="Delete Question"
                          aria-label="Delete Question"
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
            currentPage={qPage}
            totalItems={questions.length}
            pageSize={PAGE_SIZE}
            onPageChange={setQPage}
          />
        </div>
      )}

      {/* ── 1. Bulk Import Modal ── */}
      {showBulk && (
        <Modal title="📁 Bulk Import Questions (JSON / CSV)" large onClose={() => setShowBulk(false)}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <div className="upload-mode-toggle" style={{ margin: 0 }}>
                <button
                  type="button"
                  className={`upload-mode-btn${bulkFormat === 'json' ? ' active' : ''}`}
                  onClick={() => setBulkFormat('json')}>
                  {`{ }`} JSON Format
                </button>
                <button
                  type="button"
                  className={`upload-mode-btn${bulkFormat === 'csv' ? ' active' : ''}`}
                  onClick={() => setBulkFormat('csv')}>
                  📊 CSV / Excel Format
                </button>
              </div>

              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: '0.78rem', padding: '6px 12px' }}
                onClick={bulkFormat === 'json' ? downloadSampleJSON : downloadSampleCSV}>
                📥 Download {bulkFormat.toUpperCase()} Sample Template
              </button>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="form-label">
                Upload .{bulkFormat} File
              </label>
              <label className="file-dropzone" style={{ padding: '14px 20px', marginBottom: 12, background: '#f8fafc' }}>
                <input
                  type="file"
                  accept={bulkFormat === 'json' ? '.json' : '.csv,.txt'}
                  style={{ display: 'none' }}
                  onChange={handleBulkFileChange}
                />
                <span className="file-dropzone-icon">📄</span>
                <div className="file-dropzone-text">
                  {bulkFile ? `Selected: ${bulkFile.name} (${formatBytes(bulkFile.size)})` : `Click to browse .${bulkFormat} file from computer`}
                </div>
                <div className="file-dropzone-sub">
                  Or paste formatted {bulkFormat.toUpperCase()} data directly into the box below
                </div>
              </label>

              <label className="form-label">Or Paste {bulkFormat.toUpperCase()} Text</label>
              <textarea
                className="form-textarea"
                rows={8}
                style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}
                placeholder={bulkFormat === 'json'
                  ? '[\n  {\n    "questionText": "What is the caliber of 7.62mm SLR?",\n    "optionA": "5.56 mm",\n    "optionB": "7.62 mm",\n    "optionC": "9 mm",\n    "optionD": "12.7 mm",\n    "correctAnswer": "B",\n    "subject": "Weapon Training (WT)",\n    "difficulty": "Medium"\n  }\n]'
                  : 'questionText,optionA,optionB,optionC,optionD,correctAnswer,subject,difficulty\n"What is the caliber of 7.62mm SLR?","5.56 mm","7.62 mm","9 mm","12.7 mm","B","Weapon Training (WT)","Medium"'}
                value={bulkInput}
                onChange={e => setBulkInput(e.target.value)}
              />
            </div>

            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={() => setShowBulk(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={importing || (!bulkFile && !bulkInput.trim())}
                onClick={handleBulkSubmit}>
                {importing ? <><Spinner sm /> Importing Questions…</> : '⚡ Import Questions into Bank'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── 2. Manual Single Question Modal ── */}
      {showManual && (
        <Modal title={editQ ? '✏ Edit Question' : '➕ Add Question'} large
          onClose={() => { setShowManual(false); setEditQ(null); setForm(EMPTY_Q_FORM); }}>
          <form onSubmit={handleSaveQuestion}>
            <div className="form-grid single">
              <div className="form-group">
                <label className="form-label">Question Text *</label>
                <textarea className="form-textarea" required value={form.questionText}
                  onChange={e => setF('questionText', e.target.value)}
                  placeholder="Enter the full question here…" />
              </div>
            </div>
            <div style={{ marginBottom: 12 }}>
              <label className="form-label" style={{ marginBottom: 8, display: 'block' }}>Options *</label>
              <div className="options-grid">
                {['A', 'B', 'C', 'D'].map(opt => (
                  <div className="option-row" key={opt}>
                    <span className="option-label">{opt}.</span>
                    <input className="form-input" required
                      value={form[`option${opt}`]}
                      onChange={e => setF(`option${opt}`, e.target.value)}
                      placeholder={`Option ${opt}`} />
                  </div>
                ))}
              </div>
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Correct Answer *</label>
                <select className="form-select" value={form.correctAnswer}
                  onChange={e => setF('correctAnswer', e.target.value)}>
                  {['A', 'B', 'C', 'D'].map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Subject *</label>
                <select className="form-select" value={form.subject}
                  onChange={e => setF('subject', e.target.value)}>
                  {NCC_SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Difficulty</label>
                <select className="form-select" value={form.difficulty}
                  onChange={e => setF('difficulty', e.target.value)}>
                  {DIFFICULTIES.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Target Certificate</label>
                <select className="form-select" value={form.targetCert}
                  onChange={e => setF('targetCert', e.target.value)}>
                  {CERT_OPTIONS.map(c => <option key={c} value={c}>{c === 'All' ? 'All (B & C)' : `${c}-Cert`}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group" style={{ marginTop: 12 }}>
              <label className="form-label">Explanation</label>
              <textarea className="form-textarea" value={form.explanation}
                onChange={e => setF('explanation', e.target.value)}
                placeholder="Optional: explain the correct answer" />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-secondary"
                onClick={() => { setShowManual(false); setEditQ(null); setForm(EMPTY_Q_FORM); }}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? <><Spinner sm /> Saving…</> : (editQ ? '💾 Update Question' : '➕ Add Question')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── 3. Sarthi AI Question Drafter Modal (Preview -> Save) ── */}
      {showAI && (() => {
        const activeSylSubj = syllabusSubjects.find((s) => s.subjectCode === aiForm.subjectCode);
        const uploadedTopics = (activeSylSubj?.topics || []).filter((t) => Boolean(t.r2Key));

        return (
          <Modal title="⚡ Sarthi AI — Question Drafter" large onClose={() => { setShowAI(false); setAiResults([]); }}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Subject *</label>
                <select
                  className="form-select"
                  value={aiForm.subjectCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    const found = syllabusSubjects.find((s) => s.subjectCode === code);
                    const up = (found?.topics || []).filter((t) => Boolean(t.r2Key)).map((t) => t.topicCode);
                    setAiForm((p) => ({ ...p, subjectCode: code }));
                    setAiTopicCodes(up);
                  }}>
                  <optgroup label="Part I: Common Subjects (13)">
                    {NCC_COMMON_SUBJECTS.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                  </optgroup>
                  <optgroup label="Part II: Specialised Army Wing (6)">
                    {NCC_SPECIALISED_SUBJECTS.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                  </optgroup>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Target Year / Batch</label>
                <select
                  className="form-select"
                  value={aiForm.targetYear}
                  onChange={(e) => setAiForm((p) => ({ ...p, targetYear: e.target.value }))}>
                  <option value="all">All Years</option>
                  <option value="1">1st Year (Induction)</option>
                  <option value="2">2nd Year (B-Cert)</option>
                  <option value="3">3rd Year (C-Cert)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Difficulty</label>
                <select
                  className="form-select"
                  value={aiForm.difficulty}
                  onChange={(e) => setAiForm((p) => ({ ...p, difficulty: e.target.value }))}>
                  <option value="mixed">Mixed (Easy / Medium / Hard)</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Number of MCQs (1–15)</label>
                <input
                  className="form-input"
                  type="number"
                  min="1"
                  max="15"
                  value={aiForm.count}
                  onChange={(e) => setAiForm((p) => ({ ...p, count: Number(e.target.value) }))}
                />
              </div>

              <div className="form-group full-width">
                <label className="form-label">
                  Uploaded Topic PDFs for This Subject ({uploadedTopics.length} available)
                </label>
                {uploadedTopics.length > 0 ? (
                  <div className="syl-ai-topic-checklist">
                    {uploadedTopics.map((t) => {
                      const checked = aiTopicCodes.includes(t.topicCode);
                      return (
                        <label key={t.topicCode} className="syl-ai-topic-item">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAiTopicCodes((prev) =>
                                checked ? prev.filter((c) => c !== t.topicCode) : [...prev, t.topicCode]
                              )
                            }
                          />
                          <span>{t.title}</span>
                          <span className="badge badge-blue" style={{ marginLeft: 'auto' }}>{t.targetYear}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.78rem', color: '#64748b', background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    No PDFs uploaded yet for this subject — Sarthi AI will draft from official DG NCC Syllabus standards.
                  </div>
                )}
              </div>

              <div className="form-group full-width">
                <label className="form-label">Topic / Chapter Focus (Optional, max 200 chars)</label>
                <input
                  className="form-input"
                  maxLength={200}
                  value={aiForm.focusNote}
                  onChange={(e) => setAiForm((p) => ({ ...p, focusNote: e.target.value }))}
                  placeholder="e.g. Focus on .22 Rifle safety precautions and firing positions"
                />
              </div>
            </div>

            <div style={{ marginTop: 14, display: 'flex', gap: 10 }}>
              <button className="btn-primary" onClick={handleGenerate} disabled={aiLoading}>
                {aiLoading ? <><Spinner sm /> Drafting Preview…</> : '⚡ Draft Questions'}
              </button>
            </div>

            {aiResults.length > 0 && (
              <>
                <div style={{ marginTop: 18 }}>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 8, fontSize: '0.88rem' }}>
                    Preview Drafts ({aiSelectedIdx.length} of {aiResults.length} selected to save):
                  </div>
                  <div className="ai-generated-list">
                    {aiResults.map((q, i) => {
                      const isChecked = aiSelectedIdx.includes(i);
                      return (
                        <div key={i} className="ai-question-preview">
                          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setAiSelectedIdx((prev) =>
                                  isChecked ? prev.filter((idx) => idx !== i) : [...prev, i]
                                )
                              }
                            />
                            <div style={{ flex: 1 }}>
                              <div className="q-text">
                                {i + 1}. {q.questionText}
                                {q.isRedundant && (
                                  <span className="badge badge-gold" style={{ marginLeft: 8 }}>
                                    ⚠️ {q.similarityPct}% similar to existing
                                  </span>
                                )}
                              </div>
                              {q.options && (
                                <div className="q-options">
                                  {Array.isArray(q.options)
                                    ? q.options.map(o => <span key={o.id} style={{ marginRight: 12 }}>{o.id}. {o.text}</span>)
                                    : Object.entries(q.options).map(([k, v]) => <span key={k} style={{ marginRight: 12 }}>{k}. {v}</span>)}
                                </div>
                              )}
                              <div className="q-answer">✓ Correct: {q.correctOption || q.correctAnswer} • {q.difficulty}</div>
                            </div>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-secondary" onClick={() => setShowAI(false)}>Cancel</button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={aiSavingBank || aiSelectedIdx.length === 0}
                    onClick={handleSaveAiDraftsToBank}>
                    {aiSavingBank ? 'Saving…' : `✓ Save ${aiSelectedIdx.length} to Question Bank`}
                  </button>
                </div>
              </>
            )}

            {!aiResults.length && (
              <div className="modal-footer">
                <button className="btn-secondary" onClick={() => setShowAI(false)}>Close</button>
              </div>
            )}
          </Modal>
        );
      })()}

      {/* ── 4. 0-Token Redundancy Check Modal ── */}
      {showRedundancy && (
        <Modal title="🔍 Question Bank Redundancy Summary (0 AI Tokens)" large onClose={() => setShowRedundancy(false)}>
          {redundancyLoading ? (
            <div className="loading-row"><Spinner /> Scanning questions…</div>
          ) : (
            <div>
              <p style={{ fontSize: '0.86rem', color: '#334155', marginTop: 0 }}>
                Scanned <strong>{redundancyData.totalScanned}</strong> question(s). Found{' '}
                <strong>{redundancyData.redundantPairsCount}</strong> near-duplicate pair(s) (≥75% overlap).
              </p>
              {redundancyData.pairs?.length > 0 ? (
                <div className="ai-generated-list">
                  {redundancyData.pairs.map((p, idx) => (
                    <div key={idx} className="ai-question-preview">
                      <div style={{ fontWeight: 700, color: '#b45309', fontSize: '0.78rem', marginBottom: 4 }}>
                        {p.similarityPct}% Similar ({p.questionA.subjectCode})
                      </div>
                      <div style={{ fontSize: '0.83rem', marginBottom: 4 }}>A: {p.questionA.questionText}</div>
                      <div style={{ fontSize: '0.83rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span>B: {p.questionB.questionText}</span>
                        <button
                          type="button"
                          className="btn-danger"
                          style={{ padding: '3px 8px', fontSize: '0.74rem', flexShrink: 0 }}
                          onClick={() =>
                            setDeleteTargetQ({
                              _id: p.questionB._id,
                              label: p.questionB.questionText,
                              fromRedundancy: true,
                            })
                          }>
                          Delete B
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: 16, background: '#f0fdf4', borderRadius: 8, color: '#166534', fontSize: '0.86rem' }}>
                  ✓ No near-duplicate questions found!
                </div>
              )}
            </div>
          )}
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={() => setShowRedundancy(false)}>Close</button>
          </div>
        </Modal>
      )}
      {/* ── 5. Delete Question Confirmation Modal ── */}
      {deleteTargetQ && (
        <Modal title="Delete Question" onClose={() => setDeleteTargetQ(null)}>
          <p style={{ fontSize: '0.88rem', color: '#334155', lineHeight: 1.5, marginTop: 0 }}>
            Remove this question from the Question Bank?
          </p>
          <div style={{ fontSize: '0.84rem', color: '#0f172a', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '10px 12px', marginBottom: 14 }}>
            {deleteTargetQ.label}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" disabled={deletingQ} onClick={() => setDeleteTargetQ(null)}>
              Cancel
            </button>
            <button type="button" className="btn-danger" disabled={deletingQ} onClick={handleConfirmDeleteQ}>
              {deletingQ ? 'Deleting…' : 'Delete Question'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 3 — Mock & Unit Tests Manager
// ═══════════════════════════════════════════════════════════════════════════════
const CLUSTER_PRESETS = [
  {
    label: 'Drill & Weaponry',
    codes: ['D', 'WT', 'FCBC'],
    desc: 'Foot Drill, WT & Field Craft',
  },
  {
    label: 'Tactical & Field Ops',
    codes: ['MR', 'INF', 'MH'],
    desc: 'Map Reading, Weapons & Military History',
  },
  {
    label: 'Leadership & General',
    codes: ['N', 'NI', 'LD', 'DM'],
    desc: 'NCC General, Leadership, Integration & Disaster',
  },
  {
    label: 'Social & Health',
    codes: ['HH', 'SS', 'ADV', 'E'],
    desc: 'Health, Community, Adventure & Environment',
  },
];

const EMPTY_TEST_FORM = {
  title: 'Weapon Training',
  type: 'unit_test', // 'mock' (self-paced) | 'unit_test' (scheduled official)
  targetBatch: '2', // 'all' | '1' | '2' | '3'
  targetYear: '2',
  targetCert: 'B',
  scopeMode: 'single', // 'single' | 'cluster' | 'full'
  selectedSubjects: ['WT'], // selected subjects
  subjectScope: 'WT', // 'all' | 'cluster' | single subjectCode
  duration: 45,
  passPercent: 50,
  examDate: getTodayISTIso(),
  startTime: '10:00',
  endTime: '11:00',
  startDate: '',
  endDate: '',
  status: 'draft', // 'draft' by default (prevents accidental premature publishing)
  questionSource: 'bank_auto', // 'bank_auto' | 'ai_generate' | 'manual_select'
  autoCount: 30,
  aiCount: 15,
  shuffleQuestions: true,
  shuffleOptions: true,
  maxTabSwitches: 3,
  autoSubmitOnExpiry: true,
};

function generateTestSuggestedTitle(type, targetBatch, scopeMode = 'cluster', selectedSubjects = [], singleSubjectCode = 'all') {
  if (scopeMode === 'full') {
    return 'Full Syllabus';
  }

  if (scopeMode === 'cluster') {
    if (!selectedSubjects || selectedSubjects.length === 0) {
      return 'Subject Cluster';
    }
    const names = selectedSubjects
      .map(code => {
        const s = ALL_NCC_SUBJECTS.find(sub => sub.code === code);
        return s ? s.name.split(' (')[0] : code;
      })
      .filter(Boolean);

    if (names.length <= 3) {
      return names.join(' & ');
    }
    return `${names.length}-Subject Cluster`;
  }

  const subjObj = ALL_NCC_SUBJECTS.find(s => s.code === singleSubjectCode);
  return subjObj ? subjObj.name.split(' (')[0] : (singleSubjectCode || 'Subject');
}

function getTestDisplay(t) {
  const isCluster = Array.isArray(t.subjectCodes) && t.subjectCodes.length > 1;
  const isSingle = Boolean(t.subjectCode && t.subjectCode !== 'all' && !isCluster);

  let title = String(t.title || '').trim();
  // Clean legacy auto-generated titles that repeat Batch/Type columns
  const cleaned = title
    .replace(/^(?:B-Certificate|C-Certificate|1st Year|General NCC)\s+/i, '')
    .replace(/\s+(?:Mock Test|Assessment Test)$/i, '')
    .replace(/^Modular\s+Cluster\s*\((\d+)\s*Subjects?\)$/i, '$1-Subject Cluster')
    .replace(/^(?:Mock Test|Assessment Test):\s*/i, '')
    .trim();
  if (cleaned) title = cleaned;

  let subline = '';
  if (isCluster) {
    subline = t.subjectCodes.join(', ');
  } else if (isSingle) {
    const sName = t.subjectName || t.subjectCode || '';
    if (sName && sName.toLowerCase() !== title.toLowerCase()) {
      subline = sName;
    }
  } else {
    subline = '19 Subjects';
  }
  return { title: title || 'NCC Test', subline };
}

function getTestBatchLabel(targetYear) {
  if (targetYear === '1') return '1st Year';
  if (targetYear === '2') return '2nd Year';
  if (targetYear === '3') return '3rd Year';
  return 'All';
}

function TestsTab({ onBanner, onChanged = () => {} }) {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [testSearch, setTestSearch] = useState('');
  const [testTypeFilter, setTestTypeFilter] = useState('all');
  const [testStatusFilter, setTestStatusFilter] = useState('all');
  const [testPage, setTestPage] = useState(1);
  const [deleteTargetTest, setDeleteTargetTest] = useState(null);
  const [deletingTest, setDeletingTest] = useState(false);
  const [publishingTestId, setPublishingTestId] = useState(null);
  const [publishConfirm, setPublishConfirm] = useState(null); // { mode: 'quick' | 'form', summary, test? }
  const [questionsDirty, setQuestionsDirty] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editTest, setEditTest] = useState(null);
  const [form, setForm] = useState(EMPTY_TEST_FORM);
  const [saving, setSaving] = useState(false);
  const [gradebookTest, setGradebookTest] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [subLoading, setSubLoading] = useState(false);
  const [bankQuestions, setBankQuestions] = useState([]);
  const [selectedQIds, setSelectedQIds] = useState([]);
  const [showClusterPicker, setShowClusterPicker] = useState(false);

  // 40/40/20 difficulty mix, Sarthi AI Preview & CSV Import in TestsTab
  const [difficultyMix, setDifficultyMix] = useState({ easy: 40, medium: 40, hard: 20 });
  const [aiPreviewList, setAiPreviewList] = useState([]);
  const [aiPreviewSelected, setAiPreviewSelected] = useState([]);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [csvQuestions, setCsvQuestions] = useState([]);
  const [csvFileName, setCsvFileName] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await learningApi.getTests();
      setTests(Array.isArray(data) ? data : data.data || data.tests || []);
    } catch (err) { onBanner('error', err.message); }
    finally { setLoading(false); }
  }, [onBanner]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setTestPage(1); }, [testSearch, testTypeFilter, testStatusFilter]);

  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    return tests.filter((t) => {
      const isMock = t.type === 'mock' || t.type === 'mock_test';
      if (testTypeFilter === 'mock' && !isMock) return false;
      if (testTypeFilter === 'unit_test' && isMock) return false;
      if (testStatusFilter !== 'all' && t.status !== testStatusFilter) return false;
      if (q) {
        const hay = `${t.title || ''} ${t.subjectName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tests, testSearch, testTypeFilter, testStatusFilter]);

  const pagedTests = useMemo(() => {
    const start = (testPage - 1) * PAGE_SIZE;
    return filteredTests.slice(start, start + PAGE_SIZE);
  }, [filteredTests, testPage]);

  const openCreate = () => {
    setEditTest(null);
    setQuestionsDirty(true);
    setForm(EMPTY_TEST_FORM);
    setSelectedQIds([]);
    setDifficultyMix({ easy: 40, medium: 40, hard: 20 });
    setAiPreviewList([]);
    setAiPreviewSelected([]);
    setCsvQuestions([]);
    setCsvFileName('');
    setShowClusterPicker(false);
    setShowCreate(true);
    loadBankQuestions();
  };

  const openEdit = (t) => {
    setEditTest(t);
    setQuestionsDirty(false);
    setShowClusterPicker(false);
    const yr = t.targetYear || '2';
    const isCluster = (t.subjectCodes && t.subjectCodes.length > 1) || t.scopeMode === 'cluster';
    const isSingle = (t.subjectCodes && t.subjectCodes.length === 1) || (t.subjectCode && t.subjectCode !== 'all' && t.subjectCode !== 'cluster');
    const scopeMode = isSingle ? 'single' : (isCluster ? 'cluster' : 'full');
    const selectedSubjects = t.subjectCodes && t.subjectCodes.length > 0
      ? t.subjectCodes
      : (isSingle ? [t.subjectCode || 'WT'] : ['D', 'WT', 'FCBC']);

    const startISO = t.schedule?.startDate ? new Date(t.schedule.startDate).toISOString() : (t.startDate || '');
    const endISO = t.schedule?.endDate ? new Date(t.schedule.endDate).toISOString() : (t.endDate || '');
    const examDate = startISO ? startISO.slice(0, 10) : new Date().toISOString().slice(0, 10);
    const startTime = startISO && startISO.length >= 16 ? startISO.slice(11, 16) : '10:00';
    const endTime = endISO && endISO.length >= 16 ? endISO.slice(11, 16) : '11:00';

    setForm({
      title: t.title || '',
      type: t.type === 'mock' || t.type === 'mock_test' ? 'mock' : 'unit_test',
      targetBatch: yr,
      targetYear: yr,
      targetCert: t.targetCert || 'B',
      scopeMode,
      selectedSubjects,
      subjectScope: isSingle ? (t.subjectCode || selectedSubjects[0]) : (isCluster ? 'cluster' : 'all'),
      duration: t.durationMinutes || t.duration || 45,
      passPercent: t.passPercentage || t.passPercent || 50,
      examDate,
      startTime,
      endTime,
      startDate: startISO ? startISO.slice(0, 16) : '',
      endDate: endISO ? endISO.slice(0, 16) : '',
      status: t.status || 'published',
      questionSource: t.questionIds?.length ? 'manual_select' : 'bank_auto',
      autoCount: t.questions?.length || 20,
      aiCount: 15,
      shuffleQuestions: t.antiCheat?.shuffleQuestions ?? true,
      shuffleOptions: t.antiCheat?.shuffleOptions ?? true,
      maxTabSwitches: t.antiCheat?.maxTabSwitches ?? 3,
      autoSubmitOnExpiry: t.antiCheat?.autoSubmitOnExpiry ?? true,
    });
    setSelectedQIds((t.questions || []).map(q => q.questionId || q._id).filter(Boolean));
    setShowCreate(true);
    loadBankQuestions();
  };

  const loadBankQuestions = async () => {
    try {
      const data = await learningApi.getQuestions({ limit: 100 });
      setBankQuestions(safeArray(data, 'questions'));
    } catch (err) { onBanner('error', err.message); }
  };

  const handleConfirmDeleteTest = async () => {
    if (!deleteTargetTest) return;
    setDeletingTest(true);
    try {
      await learningApi.deleteTest(deleteTargetTest._id);
      onBanner('success', 'Test deleted.');
      setDeleteTargetTest(null);
      load();
      onChanged();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setDeletingTest(false);
    }
  };

  const openPublishConfirmForDraft = (t) => {
    const isMock = t.type === 'mock' || t.type === 'mock_test';
    const qCount = t.questions?.length || t.totalMarks || 0;
    const durMins = t.durationMinutes || t.duration || 45;
    const { title, subline } = getTestDisplay(t);
    const scheduleText = !isMock && t.schedule?.startDate
      ? `${formatDateIST(t.schedule.startDate)}, ${formatTimeIST(t.schedule.startDate)}${t.schedule.endDate ? ` – ${formatTimeIST(t.schedule.endDate)}` : ''}`
      : isMock
      ? '24×7 Open'
      : 'Not scheduled';
    setPublishConfirm({
      mode: 'quick',
      test: t,
      summary: {
        title: subline ? `${title} (${subline})` : title,
        typeBatch: `${isMock ? 'Mock' : 'Assessment'} · ${getTestBatchLabel(t.targetYear)}`,
        paper: `${qCount} Qs · ${durMins} min`,
        schedule: scheduleText,
      },
    });
  };

  const handleConfirmPublish = async () => {
    if (!publishConfirm) return;
    if (publishConfirm.mode === 'quick' && publishConfirm.test) {
      const t = publishConfirm.test;
      setPublishingTestId(t._id);
      try {
        await learningApi.updateTest(t._id, { status: 'published' });
        onBanner('success', `"${t.title}" published.`);
        setPublishConfirm(null);
        load();
        onChanged();
      } catch (err) {
        onBanner('error', err.message);
      } finally {
        setPublishingTestId(null);
      }
      return;
    }
    setPublishConfirm(null);
    await executeSaveTest();
  };

  const openGradebook = async (t) => {
    setGradebookTest(t);
    setSubLoading(true);
    try {
      const res = await learningApi.getTestSubmissions(t._id);
      const list = res?.data?.submissions || res?.submissions || (Array.isArray(res?.data) ? res.data : []);
      setSubmissions(list);
    } catch (err) { onBanner('error', err.message); }
    finally { setSubLoading(false); }
  };

  const handleSaveTest = async (e) => {
    e.preventDefault();
    const isPublishingNow = form.status === 'published' && (!editTest || editTest.status !== 'published');
    if (isPublishingNow) {
      const isMock = form.type === 'mock';
      const qCount = form.questionSource === 'ai_generate'
        ? (aiPreviewSelected.length || Number(form.aiCount) || 15)
        : form.questionSource === 'csv_import'
        ? csvQuestions.length
        : (Number(form.autoCount) || 20);
      const scheduleText = isMock
        ? '24×7 Open'
        : form.examDate
        ? `${formatDateIST(form.examDate)}, ${formatTimeIST(`${form.examDate}T${form.startTime || '10:00'}:00`)} – ${formatTimeIST(`${form.examDate}T${form.endTime || '11:00'}:00`)}`
        : 'Not scheduled';
      setPublishConfirm({
        mode: 'form',
        summary: {
          title: form.title.trim(),
          typeBatch: `${isMock ? 'Mock' : 'Assessment'} · ${getTestBatchLabel(form.targetYear)}`,
          paper: `${qCount} Qs · ${Number(form.duration) || 45} min`,
          schedule: scheduleText,
        },
      });
      return;
    }
    await executeSaveTest();
  };

  const executeSaveTest = async () => {
    setSaving(true);

    try {
      const isCluster = form.scopeMode === 'cluster';
      const isSingle = form.scopeMode === 'single';

      let chosenCodes = [];
      if (isCluster) {
        if (!form.selectedSubjects || form.selectedSubjects.length === 0) {
          onBanner('error', 'Please select at least 1 subject under Part I or Part II for cluster testing.');
          setSaving(false);
          return;
        }
        chosenCodes = form.selectedSubjects;
      } else if (isSingle) {
        chosenCodes = [form.subjectScope];
      }

      let finalQuestions = undefined;
      let finalQuestionIds = undefined;
      let autoPopulateCount = undefined;

      // Question source handling
      if (form.questionSource === 'ai_generate') {
        const chosenAi = aiPreviewList.filter((_, idx) => aiPreviewSelected.includes(idx));
        if (chosenAi.length > 0) {
          finalQuestions = chosenAi;
        } else {
          const count = Math.min(Number(form.aiCount) || 15, 20);
          const targetCodes = chosenCodes.length > 0 ? chosenCodes : ['N'];
          const perSubject = Math.max(1, Math.ceil(count / targetCodes.length));
          let allGenerated = [];

          for (const code of targetCodes) {
            if (allGenerated.length >= count) break;
            const aiRes = await learningApi.generateAIQuestions({
              count: Math.min(perSubject, count - allGenerated.length),
              targetCert: form.targetCert === 'both' ? 'both' : form.targetCert,
              targetYear: form.targetYear,
              subjectCode: code,
              saveToBank: true,
            });
            const payloadData = aiRes.data || aiRes;
            const list = Array.isArray(payloadData) ? payloadData : payloadData.questions || [];
            allGenerated.push(...list);
          }

          if (allGenerated.length > 0) {
            finalQuestionIds = allGenerated.map(q => q._id).filter(Boolean);
            if (finalQuestionIds.length === 0) finalQuestions = allGenerated;
          } else {
            autoPopulateCount = count;
          }
        }
      } else if (form.questionSource === 'csv_import') {
        if (csvQuestions.length === 0) {
          onBanner('error', 'Please upload a valid CSV file with questions.');
          setSaving(false);
          return;
        }
        finalQuestions = csvQuestions;
      } else {
        // Auto-pick from question bank (40/40/20 difficulty ratio)
        autoPopulateCount = Number(form.autoCount) || 20;
      }

      // Compute descriptive subject name
      let finalSubjectName = 'Full Syllabus (Combined)';
      if (isCluster) {
        const names = chosenCodes.map(c => {
          const s = ALL_NCC_SUBJECTS.find(sub => sub.code === c);
          return s ? s.name : c;
        });
        finalSubjectName = `Modular Cluster: ${names.join(', ')}`;
      } else if (isSingle) {
        const s = ALL_NCC_SUBJECTS.find(sub => sub.code === form.subjectScope);
        finalSubjectName = s ? s.name : form.subjectScope;
      }

      // Compute dates for unit_test
      let calculatedStartDate = undefined;
      let calculatedEndDate = undefined;
      if (form.type === 'unit_test') {
        if (form.examDate) {
          calculatedStartDate = `${form.examDate}T${form.startTime || '10:00'}:00`;
          calculatedEndDate = `${form.examDate}T${form.endTime || '11:00'}:00`;
        } else if (form.startDate && form.endDate) {
          calculatedStartDate = form.startDate;
          calculatedEndDate = form.endDate;
        }
      }

      const payload = {
        title: form.title.trim(),
        type: form.type === 'mock' ? 'mock' : 'unit_test',
        targetYear: form.targetYear,
        targetCert: form.targetCert,
        scopeMode: form.scopeMode,
        subjectCodes: chosenCodes,
        subjectCode: isSingle ? form.subjectScope : (isCluster ? 'cluster' : 'all'),
        subjectName: finalSubjectName,
        durationMinutes: Number(form.duration),
        passPercentage: Number(form.passPercent),
        startDate: calculatedStartDate,
        endDate: calculatedEndDate,
        schedule: calculatedStartDate && calculatedEndDate ? { startDate: calculatedStartDate, endDate: calculatedEndDate } : undefined,
        status: form.status,
        antiCheat: {
          shuffleQuestions: form.shuffleQuestions,
          shuffleOptions: form.shuffleOptions,
          maxTabSwitches: Number(form.maxTabSwitches),
          autoSubmitOnExpiry: form.autoSubmitOnExpiry,
        },
        ...(editTest && (editTest.status !== 'draft' || !questionsDirty)
          ? {}
          : {
              autoPopulateCount,
              difficultyMix: form.questionSource === 'bank_auto' ? difficultyMix : undefined,
              questionIds: finalQuestionIds,
              questions: finalQuestions,
            }),
      };

      if (editTest) {
        await learningApi.updateTest(editTest._id, payload);
        onBanner('success', 'Test updated successfully!');
      } else {
        await learningApi.createTest(payload);
        onBanner('success', form.type === 'mock' ? 'Mock test saved.' : 'Assessment test saved.');
      }

      setShowCreate(false);
      setEditTest(null);
      load();
      onChanged();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const setF = (k, v) => setForm(prev => ({ ...prev, [k]: v }));
  const toggleQId = (id) => setSelectedQIds(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  return (
    <div style={flatTableWrapStyle}>
      <div style={flatToolbarStyle}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
          <input
            type="text"
            className="search-input"
            style={{ minWidth: 220 }}
            placeholder="Search test title…"
            value={testSearch}
            onChange={(e) => setTestSearch(e.target.value)}
          />
          <select
            className="filter-select"
            value={testTypeFilter}
            onChange={(e) => setTestTypeFilter(e.target.value)}
          >
            <option value="all">All Types</option>
            <option value="mock">Mock</option>
            <option value="unit_test">Assessment</option>
          </select>
          <select
            className="filter-select"
            value={testStatusFilter}
            onChange={(e) => setTestStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate}>+ Create Test</button>
      </div>

      {loading ? (
        <div className="loading-row"><Spinner /> Loading tests…</div>
      ) : filteredTests.length === 0 ? (
        <div style={{ padding: '44px 20px', textAlign: 'center', color: '#64748b' }}>
          <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>No tests found</div>
          <div style={{ fontSize: '0.84rem' }}>Create a mock or assessment test to get started.</div>
        </div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="qbank-table" style={{ margin: 0, minWidth: 820 }}>
              <thead>
                <tr>
                  <th style={{ width: 64 }}>S No.</th>
                  <th>Test</th>
                  <th style={{ width: 112 }}>Type</th>
                  <th style={{ width: 96 }}>Batch</th>
                  <th style={{ width: 132 }}>Paper</th>
                  <th style={{ width: 165 }}>Schedule</th>
                  <th style={{ width: 100 }}>Status</th>
                  <th style={{ width: 170, textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedTests.map((t, idx) => {
                  const isMock = t.type === 'mock' || t.type === 'mock_test';
                  const qCount = t.questions?.length || t.totalMarks || 0;
                  const durMins = t.durationMinutes || t.duration || 45;
                  const batchLabel = getTestBatchLabel(t.targetYear);
                  const { title: displayTitle, subline } = getTestDisplay(t);
                  const hasSchedule = !isMock && t.schedule?.startDate;
                  return (
                    <tr key={t._id}>
                      <td style={{ color: '#64748b', fontWeight: 600 }}>{(testPage - 1) * PAGE_SIZE + idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{displayTitle}</div>
                        {subline && (
                          <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>{subline}</div>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={`badge ${isMock ? 'badge-gray' : 'badge-blue'}`}>
                          {isMock ? 'Mock' : 'Assessment'}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{batchLabel}</td>
                      <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {qCount} Qs · {durMins} min
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                        {hasSchedule ? (
                          <div>
                            <div style={{ fontWeight: 500, color: '#0f172a' }}>{formatDateIST(t.schedule.startDate)}</div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {formatTimeIST(t.schedule.startDate)}
                              {t.schedule.endDate ? ` – ${formatTimeIST(t.schedule.endDate)}` : ''}
                            </div>
                          </div>
                        ) : isMock && t.status === 'published' ? (
                          <span style={{ color: '#15803d', fontWeight: 600 }}>24×7 Open</span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>Not published</span>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{statusBadge(t.status)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {t.status !== 'published' ? (
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ padding: '4px 10px', fontSize: '0.75rem', marginRight: 6 }}
                            disabled={publishingTestId === t._id}
                            onClick={() => openPublishConfirmForDraft(t)}
                          >
                            {publishingTestId === t._id ? '…' : 'Publish'}
                          </button>
                        ) : !isMock ? (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '4px 10px', fontSize: '0.75rem', marginRight: 6 }}
                            onClick={() => openGradebook(t)}
                          >
                            Results
                          </button>
                        ) : null}
                        <button
                          type="button"
                          style={iconBtnStyle}
                          title="Edit Test"
                          onClick={() => openEdit(t)}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          style={{ ...iconBtnStyle, color: '#dc2626' }}
                          title="Delete Test"
                          onClick={() => setDeleteTargetTest(t)}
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
            currentPage={testPage}
            totalItems={filteredTests.length}
            pageSize={PAGE_SIZE}
            onPageChange={setTestPage}
          />
        </>
      )}

      {/* ── Create / Edit Test Modal ─────────────────────────────────────── */}
      {showCreate && (
        <Modal
          title={editTest ? '✏ Edit Test Configuration' : '➕ Create New Test'}
          large
          onClose={() => { setShowCreate(false); setEditTest(null); }}>
          <form onSubmit={handleSaveTest}>

            {/* 1. Test Mode Selector */}
            <div style={{ marginBottom: 18 }}>
              <label className="form-label" style={{ marginBottom: 8 }}>Test Category *</label>
              <div className="upload-mode-toggle">
                <button
                  type="button"
                  className={`upload-mode-btn${form.type === 'mock' ? ' active' : ''}`}
                  onClick={() => {
                    setForm(prev => ({
                      ...prev,
                      type: 'mock',
                      title: generateTestSuggestedTitle('mock', prev.targetBatch, prev.scopeMode, prev.selectedSubjects, prev.subjectScope),
                    }));
                  }}>
                  Mock Test
                </button>
                <button
                  type="button"
                  className={`upload-mode-btn${form.type === 'unit_test' ? ' active' : ''}`}
                  onClick={() => {
                    setForm(prev => ({
                      ...prev,
                      type: 'unit_test',
                      title: generateTestSuggestedTitle('unit_test', prev.targetBatch, prev.scopeMode, prev.selectedSubjects, prev.subjectScope),
                    }));
                  }}>
                  Assessment Test
                </button>
              </div>
            </div>

            <div className="form-grid">
              {/* Target Cadets (Single Unified Dropdown) */}
              <div className="form-group">
                <label className="form-label">Target Cadet Batch / Exam *</label>
                <select
                  className="form-select"
                  value={form.targetBatch}
                  onChange={e => {
                    const val = e.target.value;
                    let yr = 'all', cert = 'both';
                    if (val === '1') { yr = '1'; cert = 'both'; }
                    else if (val === '2') { yr = '2'; cert = 'B'; }
                    else if (val === '3') { yr = '3'; cert = 'C'; }
                    setForm(prev => ({
                      ...prev,
                      targetBatch: val,
                      targetYear: yr,
                      targetCert: cert,
                      title: generateTestSuggestedTitle(prev.type, val, prev.scopeMode, prev.selectedSubjects, prev.subjectScope),
                    }));
                  }}>
                  <option value="all">All Cadets (General Combined Test)</option>
                  <option value="1">1st Year Cadets (Basic Induction Test)</option>
                  <option value="2">2nd Year Cadets (B-Certificate Examination)</option>
                  <option value="3">3rd Year Cadets (C-Certificate Examination)</option>
                </select>
              </div>

              {/* Test Syllabus Architecture (3 Modes in order: Single Subject, Cluster-Subjects, Full-Syllabus) */}
              <div className="form-group full-width" style={{ marginTop: 6, marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                  <label className="form-label" style={{ margin: 0, fontWeight: 700 }}>
                    Test Syllabus *
                  </label>
                  {form.scopeMode === 'cluster' && (
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy, #1a237e)', background: '#eef2ff', padding: '3px 10px', borderRadius: 4 }}>
                      Selected: {form.selectedSubjects.length} of {ALL_NCC_SUBJECTS.length} Subjects
                    </span>
                  )}
                </div>

                {/* 3 Modes in exact order: Single Subject | Cluster-Subjects | Full-Syllabus */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginBottom: 12 }}>
                  <button
                    type="button"
                    className={`category-pill${form.scopeMode === 'single' ? ' active' : ''}`}
                    style={{ textAlign: 'center', padding: '9px 12px', fontSize: '0.82rem', borderRadius: 8, border: '1.5px solid', fontWeight: 600 }}
                    onClick={() => {
                      const singleCode = form.selectedSubjects?.[0] || 'WT';
                      setForm(prev => ({
                        ...prev,
                        scopeMode: 'single',
                        subjectScope: singleCode,
                        title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'single', [], singleCode),
                      }));
                    }}>
                    Single Subject
                  </button>

                  <button
                    type="button"
                    className={`category-pill${form.scopeMode === 'cluster' ? ' active' : ''}`}
                    style={{ textAlign: 'center', padding: '9px 12px', fontSize: '0.82rem', borderRadius: 8, border: '1.5px solid', fontWeight: 600 }}
                    onClick={() => {
                      const curSelected = form.selectedSubjects?.length ? form.selectedSubjects : ['WT', 'D'];
                      setForm(prev => ({
                        ...prev,
                        scopeMode: 'cluster',
                        selectedSubjects: curSelected,
                        subjectScope: 'cluster',
                        title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', curSelected),
                      }));
                    }}>
                    Cluster-Subjects
                  </button>

                  <button
                    type="button"
                    className={`category-pill${form.scopeMode === 'full' ? ' active' : ''}`}
                    style={{ textAlign: 'center', padding: '9px 12px', fontSize: '0.82rem', borderRadius: 8, border: '1.5px solid', fontWeight: 600 }}
                    onClick={() => {
                      setForm(prev => ({
                        ...prev,
                        scopeMode: 'full',
                        subjectScope: 'all',
                        title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'full', []),
                      }));
                    }}>
                    Full-Syllabus
                  </button>
                </div>

                {/* Mode 1: Single Subject Focus */}
                {form.scopeMode === 'single' && (
                  <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: '12px 14px' }}>
                    <label className="form-label">Select Target NCC Subject *</label>
                    <select
                      className="form-select"
                      value={form.subjectScope}
                      onChange={e => {
                        const subj = e.target.value;
                        setForm(prev => ({
                          ...prev,
                          subjectScope: subj,
                          selectedSubjects: [subj],
                          title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'single', [], subj),
                        }));
                      }}>
                      <optgroup label="Part I: Common Subjects">
                        {NCC_COMMON_SUBJECTS.map(s => (
                          <option key={s.code} value={s.code}>{s.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Part II: Specialised Army Wing">
                        {NCC_SPECIALISED_SUBJECTS.map(s => (
                          <option key={s.code} value={s.code}>{s.name}</option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                )}

                {/* Mode 2: Cluster-Subjects (Same subjects dropdown list with checkbox prepended against each option) */}
                {form.scopeMode === 'cluster' && (
                  <div style={{ background: '#f8fafc', border: '1.5px solid #cbd5e1', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
                        Select Multiple Subjects for Test Syllabus:
                      </span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ fontSize: '0.74rem', padding: '3px 8px', background: '#fff', borderRadius: 5 }}
                          onClick={() => {
                            const allCodes = ALL_NCC_SUBJECTS.map(s => s.code);
                            setForm(prev => ({
                              ...prev,
                              selectedSubjects: allCodes,
                              title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', allCodes),
                            }));
                          }}>
                          Select All
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ fontSize: '0.74rem', padding: '3px 8px', color: '#c62828', borderColor: '#fca5a5', background: '#fff', borderRadius: 5 }}
                          onClick={() => {
                            setForm(prev => ({
                              ...prev,
                              selectedSubjects: [],
                              title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', []),
                            }));
                          }}>
                          Clear
                        </button>
                      </div>
                    </div>

                    {/* Part I: Common Subjects */}
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--navy, #1a237e)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>Part I: Common Subjects ({NCC_COMMON_SUBJECTS.length})</span>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 500 }}>
                          ({form.selectedSubjects.filter(code => NCC_COMMON_SUBJECTS.some(s => s.code === code)).length} selected)
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
                        {NCC_COMMON_SUBJECTS.map(subj => {
                          const isChecked = form.selectedSubjects.includes(subj.code);
                          return (
                            <label
                              key={subj.code}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 10px',
                                borderRadius: 6,
                                border: isChecked ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                                background: isChecked ? '#eff6ff' : '#ffffff',
                                cursor: 'pointer',
                                fontSize: '0.78rem',
                                color: isChecked ? '#1e40af' : '#334155',
                                fontWeight: isChecked ? 600 : 400,
                              }}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  const updated = isChecked
                                    ? form.selectedSubjects.filter(c => c !== subj.code)
                                    : [...form.selectedSubjects, subj.code];
                                  setForm(prev => ({
                                    ...prev,
                                    selectedSubjects: updated,
                                    title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', updated),
                                  }));
                                }}
                              />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {subj.name}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Part II: Specialised Army Wing */}
                    <div>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#9d174d', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>Part II: Specialised Army Wing ({NCC_SPECIALISED_SUBJECTS.length})</span>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 500 }}>
                          ({form.selectedSubjects.filter(code => NCC_SPECIALISED_SUBJECTS.some(s => s.code === code)).length} selected)
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
                        {NCC_SPECIALISED_SUBJECTS.map(subj => {
                          const isChecked = form.selectedSubjects.includes(subj.code);
                          return (
                            <label
                              key={subj.code}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 10px',
                                borderRadius: 6,
                                border: isChecked ? '1.5px solid #db2777' : '1px solid #cbd5e1',
                                background: isChecked ? '#fdf2f8' : '#ffffff',
                                cursor: 'pointer',
                                fontSize: '0.78rem',
                                color: isChecked ? '#9d174d' : '#334155',
                                fontWeight: isChecked ? 600 : 400,
                              }}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  const updated = isChecked
                                    ? form.selectedSubjects.filter(c => c !== subj.code)
                                    : [...form.selectedSubjects, subj.code];
                                  setForm(prev => ({
                                    ...prev,
                                    selectedSubjects: updated,
                                    title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', updated),
                                  }));
                                }}
                              />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {subj.name}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Mode 3: Full-Syllabus */}
                {form.scopeMode === 'full' && (
                  <div style={{ background: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: 8, padding: '12px 16px', fontSize: '0.82rem', color: '#166534', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span>
                      <strong>Full Syllabus Board Examination:</strong> Questions will be selected evenly across all 19 Common &amp; Specialised subjects, replicating the official B/C Certificate Directorate Board Examination paper.
                    </span>
                  </div>
                )}
              </div>

              {/* Title */}
              <div className="form-group full-width">
                <label className="form-label">Test Title *</label>
                <input
                  className="form-input"
                  required
                  value={form.title}
                  onChange={e => setF('title', e.target.value)}
                  placeholder="e.g. B-Certificate Weapon Training Assessment Test"
                />
              </div>

              {/* Conditional Schedule Window */}
              {form.type === 'unit_test' ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, gridColumn: '1 / -1' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Date *</label>
                      <input
                        className="form-input"
                        type="date"
                        required={form.type === 'unit_test'}
                        value={form.examDate || ''}
                        onChange={e => setF('examDate', e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Start Time *</label>
                      <input
                        className="form-input"
                        type="time"
                        required={form.type === 'unit_test'}
                        value={form.startTime || '10:00'}
                        onChange={e => setF('startTime', e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">End Time *</label>
                      <input
                        className="form-input"
                        type="time"
                        required={form.type === 'unit_test'}
                        value={form.endTime || '11:00'}
                        onChange={e => setF('endTime', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-group full-width" style={{ marginTop: 6, marginBottom: 10 }}>
                    <div style={{
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '8px 12px',
                      fontSize: '0.8rem',
                      color: 'var(--navy, #1a237e)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      <span>Cadets will be notified of the scheduled Unit Test on the specified date and time window.</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="form-group full-width" style={{ marginBottom: 12 }}>
                  <div style={{
                    background: '#f0fdf4',
                    border: '1.5px solid #bbf7d0',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    fontSize: '0.82rem',
                    color: '#15803d',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}>
                    <span>🟢</span>
                    <span>24x7 Open Practice: This mock test is always accessible to cadets for unlimited preparation.</span>
                  </div>
                </div>
              )}

              {/* Duration & Passing Cutoff */}
              <div className="form-group">
                <label className="form-label">Duration (Minutes) *</label>
                <input
                  className="form-input"
                  type="number"
                  min="5"
                  max="180"
                  required
                  value={form.duration}
                  onChange={e => setF('duration', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Passing Cutoff (%)</label>
                <input
                  className="form-input"
                  type="number"
                  min="1"
                  max="100"
                  value={form.passPercent}
                  onChange={e => setF('passPercent', e.target.value)}
                />
              </div>
            </div>

            {/* 2. Questions Source Selector */}
            <div style={{ marginTop: 22, borderTop: '1px solid #e2e8f0', paddingTop: 18 }}>
              <div className="form-label" style={{ marginBottom: 10, display: 'block', fontSize: '0.92rem' }}>
                Questions Source
              </div>

              {editTest && editTest.status === 'published' ? (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px', fontSize: '0.84rem', color: '#475569' }}>
                  Questions are locked after publishing ({editTest.questions?.length || editTest.totalMarks || 0} Qs) so submitted scores stay accurate.
                </div>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: 14 }}>
                    <div
                      className={`category-pill${form.questionSource === 'bank_auto' ? ' active' : ''}`}
                      style={{ textAlign: 'center', padding: '10px 14px', borderRadius: '8px', cursor: 'pointer' }}
                      onClick={() => { setQuestionsDirty(true); setF('questionSource', 'bank_auto'); }}>
                      Auto-Pick (Bank)
                    </div>
                    <div
                      className={`category-pill${form.questionSource === 'ai_generate' ? ' active' : ''}`}
                      style={{ textAlign: 'center', padding: '10px 14px', borderRadius: '8px', cursor: 'pointer' }}
                      onClick={() => { setQuestionsDirty(true); setF('questionSource', 'ai_generate'); }}>
                      Draft via Sarthi AI
                    </div>
                    <div
                      className={`category-pill${form.questionSource === 'csv_import' ? ' active' : ''}`}
                      style={{ textAlign: 'center', padding: '10px 14px', borderRadius: '8px', cursor: 'pointer' }}
                      onClick={() => { setQuestionsDirty(true); setF('questionSource', 'csv_import'); }}>
                      Import CSV
                    </div>
                  </div>

                  {/* Mode A: Auto-Pick (Bank) with 40/40/20 Difficulty Mix */}
                  {form.questionSource === 'bank_auto' && (
                    <div style={{ background: '#f8fafc', padding: '14px 16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}>
                        <div>
                          <label className="form-label">Total Questions</label>
                          <input
                            className="form-input"
                            type="number"
                            min="5"
                            max="100"
                            value={form.autoCount}
                            style={{ maxWidth: 120 }}
                            onChange={e => { setQuestionsDirty(true); setF('autoCount', e.target.value); }}
                          />
                        </div>
                        <div>
                          <label className="form-label">Easy (%)</label>
                          <input
                            className="form-input"
                            type="number"
                            min="0"
                            max="100"
                            style={{ maxWidth: 85 }}
                            value={difficultyMix.easy}
                            onChange={e => { setQuestionsDirty(true); setDifficultyMix(m => ({ ...m, easy: Number(e.target.value) })); }}
                          />
                        </div>
                        <div>
                          <label className="form-label">Medium (%)</label>
                          <input
                            className="form-input"
                            type="number"
                            min="0"
                            max="100"
                            style={{ maxWidth: 85 }}
                            value={difficultyMix.medium}
                            onChange={e => { setQuestionsDirty(true); setDifficultyMix(m => ({ ...m, medium: Number(e.target.value) })); }}
                          />
                        </div>
                        <div>
                          <label className="form-label">Hard (%)</label>
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        max="100"
                        style={{ maxWidth: 85 }}
                        value={difficultyMix.hard}
                        onChange={e => { setQuestionsDirty(true); setDifficultyMix(m => ({ ...m, hard: Number(e.target.value) })); }}
                      />
                    </div>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: '#1a237e', display: 'block', marginTop: 8, fontWeight: 600 }}>
                    {form.scopeMode === 'full'
                      ? `🎲 Auto-pulls across all 19 subjects (${difficultyMix.easy}% Easy / ${difficultyMix.medium}% Med / ${difficultyMix.hard}% Hard).`
                      : form.scopeMode === 'cluster'
                      ? `🎯 Auto-pulls across ${form.selectedSubjects.length} selected subjects (${difficultyMix.easy}/${difficultyMix.medium}/${difficultyMix.hard} mix).`
                      : `🎲 Auto-pulls strictly from ${ALL_NCC_SUBJECTS.find(s => s.code === form.subjectScope)?.name || form.subjectScope} (${difficultyMix.easy}/${difficultyMix.medium}/${difficultyMix.hard} mix).`}
                  </span>
                </div>
              )}

              {/* Mode B: Draft via Sarthi AI (Preview -> Finalize -> Auto-save to Bank) */}
              {form.questionSource === 'ai_generate' && (
                <div style={{ background: '#fffbeb', padding: '14px 16px', borderRadius: '8px', border: '1.5px solid #fde68a' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <label className="form-label" style={{ color: '#92400e' }}>
                        Number of Questions to Draft via Sarthi AI (1–20)
                      </label>
                      <input
                        className="form-input"
                        type="number"
                        min="1"
                        max="20"
                        value={form.aiCount}
                        style={{ maxWidth: 140 }}
                        onChange={e => setF('aiCount', e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={aiDrafting}
                      onClick={async () => {
                        setAiDrafting(true);
                        try {
                          const targetCodes = form.scopeMode === 'cluster'
                            ? form.selectedSubjects
                            : form.scopeMode === 'single'
                            ? [form.subjectScope]
                            : ['N'];
                          const count = Math.min(Number(form.aiCount) || 10, 20);
                          const perSubj = Math.max(1, Math.ceil(count / targetCodes.length));
                          let drafted = [];
                          for (const code of targetCodes) {
                            if (drafted.length >= count) break;
                            const res = await learningApi.generateAIQuestions({
                              subjectCode: code,
                              targetCert: form.targetCert === 'both' ? 'both' : form.targetCert,
                              targetYear: form.targetYear,
                              count: Math.min(perSubj, count - drafted.length),
                              difficulty: 'mixed',
                              saveToBank: false,
                            });
                            const payload = res.data || res;
                            const list = Array.isArray(payload) ? payload : payload.questions || [];
                            drafted.push(...list);
                          }
                          setAiPreviewList(drafted);
                          setAiPreviewSelected(drafted.map((_, idx) => idx));
                          setQuestionsDirty(true);
                          onBanner('success', `Drafted ${drafted.length} preview MCQs! Review and submit test to save.`);
                        } catch (err) {
                          onBanner('error', err.message);
                        } finally {
                          setAiDrafting(false);
                        }
                      }}>
                      {aiDrafting ? <><Spinner sm /> Drafting Preview…</> : '⚡ Generate Preview'}
                    </button>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: '#b45309', display: 'block', marginTop: 6 }}>
                    Sarthi AI drafts fresh MCQs from uploaded topic PDFs; finalizing the test also saves them into Question Bank.
                  </span>

                  {aiPreviewList.length > 0 && (
                    <div className="ai-generated-list" style={{ marginTop: 10, maxHeight: 200 }}>
                      {aiPreviewList.map((q, i) => {
                        const checked = aiPreviewSelected.includes(i);
                        return (
                          <div key={i} className="ai-question-preview">
                            <label style={{ display: 'flex', gap: 8, cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setAiPreviewSelected((prev) =>
                                    checked ? prev.filter((idx) => idx !== i) : [...prev, i]
                                  )
                                }
                              />
                              <div>
                                <div className="q-text">{i + 1}. {q.questionText}</div>
                                <div className="q-answer">✓ {q.correctOption} • {q.subjectName || q.subjectCode}</div>
                              </div>
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Mode C: Import CSV from Device */}
              {form.questionSource === 'csv_import' && (
                <div style={{ background: '#f8fafc', padding: '14px 16px', borderRadius: '8px', border: '1.5px solid #cbd5e1' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                    <label className="form-label" style={{ margin: 0 }}>
                      Upload Prepared CSV File from Your Device *
                    </label>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: '0.76rem', padding: '4px 10px' }}
                      onClick={() => {
                        const csvContent = 'questionText,optionA,optionB,optionC,optionD,correctAnswer,subject,difficulty,marks,explanation\n' +
                          '"What is the normal rate of fire of 7.62mm SLR?","10 rounds/min","20 rounds/min","30 rounds/min","60 rounds/min","B","Weapon Training","Medium",1,"Normal rate is 20 rds/min."';
                        const blob = new Blob([csvContent], { type: 'text/csv' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'ncc_test_questions_sample.csv';
                        a.click();
                      }}>
                      📥 Sample CSV Template
                    </button>
                  </div>

                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setCsvFileName(file.name);
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        const parsed = parseQuestionsCSV(String(ev.target?.result || '')).map((q) => ({
                          questionText: q.questionText,
                          options: [
                            { id: 'A', text: q.optionA || '' },
                            { id: 'B', text: q.optionB || '' },
                            { id: 'C', text: q.optionC || '' },
                            { id: 'D', text: q.optionD || '' },
                          ].filter((o) => o.text),
                          correctOption: (q.correctAnswer || 'A').toUpperCase(),
                          subjectCode: ALL_NCC_SUBJECTS.find((s) => s.name.toLowerCase() === (q.subject || '').toLowerCase())?.code || form.subjectScope || 'N',
                          subjectName: q.subject || 'NCC',
                          difficulty: (q.difficulty || 'medium').toLowerCase(),
                          marks: Number(q.marks) || 1,
                          explanation: q.explanation || '',
                          source: 'csv_test_import',
                        }));
                        setCsvQuestions(parsed);
                        if (parsed.length > 0) setQuestionsDirty(true);
                        if (parsed.length === 0) {
                          onBanner('error', 'No valid questions parsed from CSV. Check header format.');
                        } else {
                          onBanner('success', `Parsed ${parsed.length} question(s) from "${file.name}".`);
                        }
                      };
                      reader.readAsText(file);
                    }}
                  />

                  {csvQuestions.length > 0 && (
                    <div style={{ marginTop: 10, fontSize: '0.82rem', color: '#15803d', fontWeight: 600 }}>
                      ✓ Ready: {csvQuestions.length} question(s) from <code>{csvFileName}</code> (new items will also be saved to Question Bank).
                    </div>
                  )}
                </div>
              )}
                </>
              )}
            </div>

            {/* 3. Anti-Cheat & Surveillance (Prominent) */}
            <div style={{ marginTop: 22, borderTop: '1px solid #e2e8f0', paddingTop: 18 }}>
              <div className="form-label" style={{ marginBottom: 12, display: 'block', fontSize: '0.92rem' }}>
                🛡️ Anti-Cheat & Surveillance Locks
              </div>

              <div className="form-toggle-row">
                <div>
                  <div className="form-toggle-label">Shuffle Question Sequence</div>
                  <div className="form-toggle-desc">Each cadet receives questions in a different random order</div>
                </div>
                <Toggle checked={form.shuffleQuestions} onChange={v => setF('shuffleQuestions', v)} />
              </div>

              <div className="form-toggle-row">
                <div>
                  <div className="form-toggle-label">Shuffle Answer Options (A/B/C/D)</div>
                  <div className="form-toggle-desc">Prevents side-by-side option copying</div>
                </div>
                <Toggle checked={form.shuffleOptions} onChange={v => setF('shuffleOptions', v)} />
              </div>

              <div className="form-toggle-row">
                <div>
                  <div className="form-toggle-label">Auto-Submit on Timer Expiry</div>
                  <div className="form-toggle-desc">Auto-submits test when the duration reaches zero</div>
                </div>
                <Toggle checked={form.autoSubmitOnExpiry} onChange={v => setF('autoSubmitOnExpiry', v)} />
              </div>

              <div className="form-toggle-row">
                <div>
                  <div className="form-toggle-label">Max Allowed Tab Switches / Minimizations</div>
                  <div className="form-toggle-desc">Auto-submits the test when the limit is reached</div>
                </div>
                <input
                  className="form-input"
                  type="number"
                  min="1"
                  max="10"
                  value={form.maxTabSwitches}
                  style={{ width: 80 }}
                  onChange={e => setF('maxTabSwitches', e.target.value)}
                />
              </div>
            </div>

            {/* 4. Publication Status (Draft vs Published) */}
            <div style={{ marginTop: 22, borderTop: '1px solid #e2e8f0', paddingTop: 18 }}>
              <div className="form-label" style={{ marginBottom: 8, display: 'block', fontWeight: 700 }}>
                🚀 Visibility &amp; Publication Status *
              </div>
              <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="radio"
                    name="testStatus"
                    value="draft"
                    checked={form.status === 'draft'}
                    onChange={() => setF('status', 'draft')}
                  />
                  <span style={{ fontWeight: 600, color: '#334155' }}>⚪ Save as Draft (Default • Private to Officer)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="radio"
                    name="testStatus"
                    value="published"
                    checked={form.status === 'published'}
                    onChange={() => setF('status', 'published')}
                  />
                  <span style={{ fontWeight: 700, color: '#16a34a' }}>🟢 Publish Live to Cadets Immediately</span>
                </label>
              </div>
            </div>

            <div className="modal-footer" style={{ marginTop: 24 }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={saving}
                onClick={() => { setShowCreate(false); setEditTest(null); }}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? (
                  <><Spinner sm /> Saving Test…</>
                ) : editTest ? (
                  '💾 Update Test'
                ) : form.status === 'draft' ? (
                  '📝 Save as Draft'
                ) : (
                  form.type === 'mock' ? '🎯 Publish Mock Test' : '⏱️ Schedule Unit Test'
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Results Modal (Assessment Tests only — exact columns: Reg. No. | Name | Score | % | Status) */}
      {gradebookTest && (
        <Modal title={`Results — ${gradebookTest.title}`} large
          onClose={() => { setGradebookTest(null); setSubmissions([]); }}>
          {subLoading ? (
            <div className="loading-row"><Spinner /> Loading results…</div>
          ) : submissions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-text">No submissions yet.</div>
            </div>
          ) : (
            <div className="submissions-table-wrap">
              <table className="submissions-table">
                <thead>
                  <tr>
                    <th>Reg. No.</th>
                    <th>Name</th>
                    <th>Score</th>
                    <th>%</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((s) => {
                    const score = s.totalScore ?? s.score ?? 0;
                    const max = s.maxScore ?? s.total ?? 0;
                    const pct = s.percentage ?? (max ? Math.round((score / max) * 100) : 0);
                    const passed = typeof s.isPassed === 'boolean'
                      ? s.isPassed
                      : pct >= (gradebookTest.passPercentage ?? 50);
                    return (
                      <tr key={s._id}>
                        <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{s.regimentalNo || s.regNo || '—'}</td>
                        <td style={{ fontWeight: 500 }}>{s.cadetName || s.cadet?.name || '—'}</td>
                        <td><strong>{score}</strong>/{max}</td>
                        <td>{pct}%</td>
                        <td>
                          <span className={`badge ${passed ? 'badge-green' : 'badge-red'}`}>
                            {passed ? 'Pass' : 'Fail'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={() => { setGradebookTest(null); setSubmissions([]); }}>Close</button>
          </div>
        </Modal>
      )}

      {publishConfirm && (
        <Modal title="Publish Test?" onClose={() => setPublishConfirm(null)}>
          <p style={{ fontSize: '0.86rem', color: '#475569', marginTop: 0, marginBottom: 12 }}>
            This test will become visible to cadets immediately. Confirm details:
          </p>
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px', fontSize: '0.84rem', display: 'grid', gap: 6, marginBottom: 14 }}>
            <div><strong style={{ color: '#334155' }}>Test:</strong> {publishConfirm.summary.title}</div>
            <div><strong style={{ color: '#334155' }}>Type &amp; Batch:</strong> {publishConfirm.summary.typeBatch}</div>
            <div><strong style={{ color: '#334155' }}>Paper:</strong> {publishConfirm.summary.paper}</div>
            <div><strong style={{ color: '#334155' }}>Schedule:</strong> {publishConfirm.summary.schedule}</div>
          </div>
          <div className="modal-footer">
            <button
              type="button"
              className="btn-secondary"
              disabled={Boolean(publishingTestId) || saving}
              onClick={() => setPublishConfirm(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={Boolean(publishingTestId) || saving}
              onClick={handleConfirmPublish}
            >
              {publishingTestId || saving ? 'Publishing…' : 'Confirm Publish'}
            </button>
          </div>
        </Modal>
      )}

      {deleteTargetTest && (
        <Modal title="Delete Test" onClose={() => setDeleteTargetTest(null)}>
          <p style={{ fontSize: '0.88rem', color: '#334155', lineHeight: 1.5, marginTop: 0 }}>
            Delete <strong>{deleteTargetTest.title}</strong> and its submissions?
          </p>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" disabled={deletingTest} onClick={() => setDeleteTargetTest(null)}>
              Cancel
            </button>
            <button type="button" className="btn-danger" disabled={deletingTest} onClick={handleConfirmDeleteTest}>
              {deletingTest ? 'Deleting…' : 'Delete Test'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 4 — B & C Cert PYQ Hub
// ═══════════════════════════════════════════════════════════════════════════════
const CURRENT_PYQ_YEAR = new Date().getFullYear();

const generatePYQTitle = (cert, yr) => `${yr} ${cert}-Certificate Official Question Paper`;

const EMPTY_PYQ_FORM = {
  title: generatePYQTitle('B', CURRENT_PYQ_YEAR),
  examType: 'B',
  year: CURRENT_PYQ_YEAR,
  totalMarks: 350,
  timeAllowed: 3,
  paperUrl: '',
  answerKeyUrl: '',
};

function PYQHubTab({ onBanner, onChanged = () => {} }) {
  const [pyqs, setPyqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCert, setFilterCert] = useState('All');
  const [filterYear, setFilterYear] = useState('All');
  const [pyqPage, setPyqPage] = useState(1);
  const [showUpload, setShowUpload] = useState(false);
  const [editingPYQ, setEditingPYQ] = useState(null);
  const [deleteTargetPYQ, setDeleteTargetPYQ] = useState(null);
  const [deletingPYQ, setDeletingPYQ] = useState(false);
  const [form, setForm] = useState(EMPTY_PYQ_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadMode, setUploadMode] = useState('file'); // 'file' | 'url'
  const [selectedPaperFile, setSelectedPaperFile] = useState(null);
  const [selectedKeyFile, setSelectedKeyFile] = useState(null);

  const yearOptions = ['All', ...Array.from({ length: 12 }, (_, i) => String(CURRENT_PYQ_YEAR - i))];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await learningApi.getPYQs({
        examType: filterCert !== 'All' ? filterCert : undefined,
        year: filterYear !== 'All' ? filterYear : undefined,
      });
      setPyqs(safeArray(data, 'pyqs'));
    } catch (err) { onBanner('error', err.message); }
    finally { setLoading(false); }
  }, [filterCert, filterYear, onBanner]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPyqPage(1); }, [filterCert, filterYear]);

  const pagedPYQs = useMemo(() => {
    const start = (pyqPage - 1) * PAGE_SIZE;
    return pyqs.slice(start, start + PAGE_SIZE);
  }, [pyqs, pyqPage]);

  const openUploadModal = () => {
    setEditingPYQ(null);
    setSelectedPaperFile(null);
    setSelectedKeyFile(null);
    setUploadMode('file');
    setForm({
      ...EMPTY_PYQ_FORM,
      year: CURRENT_PYQ_YEAR,
      title: generatePYQTitle('B', CURRENT_PYQ_YEAR),
    });
    setShowUpload(true);
  };

  const openEditPYQModal = (p) => {
    setEditingPYQ(p);
    setSelectedPaperFile(null);
    setSelectedKeyFile(null);
    setUploadMode('file');
    setForm({
      title: p.title || '',
      examType: p.examType || 'B',
      year: p.year || CURRENT_PYQ_YEAR,
      totalMarks: p.totalMarks || 350,
      timeAllowed: p.timeAllowedHours || '',
      paperUrl: p.questionPaperUrl || p.paperUrl || '',
      answerKeyUrl: p.answerKeyUrl || '',
    });
    setShowUpload(true);
  };

  const handlePaperFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      onBanner('error', 'Question Paper file size exceeds 25 MB limit.');
      return;
    }
    setSelectedPaperFile(file);
  };

  const handleKeyFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      onBanner('error', 'Answer Key file size exceeds 25 MB limit.');
      return;
    }
    setSelectedKeyFile(file);
  };

  const handleConfirmDeletePYQ = async () => {
    if (!deleteTargetPYQ) return;
    setDeletingPYQ(true);
    try {
      await learningApi.deletePYQ(deleteTargetPYQ._id);
      onBanner('success', 'PYQ paper deleted.');
      setDeleteTargetPYQ(null);
      load();
      onChanged();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setDeletingPYQ(false);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      let finalPaperUrl = form.paperUrl;
      let finalKeyUrl = form.answerKeyUrl;

      if (uploadMode === 'file') {
        if (!selectedPaperFile && !finalPaperUrl) {
          onBanner('error', 'Please choose a Question Paper PDF to upload.');
          setSaving(false);
          return;
        }

        if (selectedPaperFile) {
          const fdPaper = new FormData();
          fdPaper.append('file', selectedPaperFile);
          const resPaper = await learningApi.uploadResourceFile(fdPaper);
          finalPaperUrl = resPaper.fileUrl || resPaper.data?.fileUrl;
        }

        if (selectedKeyFile) {
          const fdKey = new FormData();
          fdKey.append('file', selectedKeyFile);
          const resKey = await learningApi.uploadResourceFile(fdKey);
          finalKeyUrl = resKey.fileUrl || resKey.data?.fileUrl;
        }
      } else {
        if (!finalPaperUrl) {
          onBanner('error', 'Please provide a valid Question Paper URL.');
          setSaving(false);
          return;
        }
      }

      const payload = {
        title: form.title.trim(),
        examType: form.examType,
        year: Number(form.year),
        directorate: 'NER Directorate',
        questionPaperUrl: finalPaperUrl,
        answerKeyUrl: finalKeyUrl || '',
        totalMarks: Number(form.totalMarks) || 350,
      };

      if (editingPYQ) {
        await learningApi.updatePYQ(editingPYQ._id, payload);
        onBanner('success', 'PYQ paper updated.');
      } else {
        await learningApi.createPYQ(payload);
        onBanner('success', `${form.examType}-Certificate Question Paper uploaded.`);
      }

      setShowUpload(false);
      setEditingPYQ(null);
      setSelectedPaperFile(null);
      setSelectedKeyFile(null);
      setForm(EMPTY_PYQ_FORM);
      load();
      onChanged();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const setF = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderLeft: '3px solid var(--navy, #1a237e)',
          borderRadius: 8,
          padding: '10px 14px',
          fontSize: '0.8rem',
          color: '#334155',
          lineHeight: 1.5,
        }}
      >
        DG NCC written exams follow the <strong>OMR MCQ pattern</strong> (175 questions, 350 marks). Typical duration is <strong>2 hours (120 min) to 2.5 hours (150 min)</strong> — verify exact timing and negative marking against your unit&apos;s admit card / current circular.
      </div>

      <div style={flatTableWrapStyle}>
        <div style={flatToolbarStyle}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="filter-select"
              value={filterCert}
              onChange={(e) => setFilterCert(e.target.value)}
            >
              <option value="All">All</option>
              <option value="B">B-Cert</option>
              <option value="C">C-Cert</option>
            </select>
            <select
              className="filter-select"
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>
              ))}
            </select>
          </div>
          <button type="button" className="btn-primary" onClick={openUploadModal}>+ Upload Paper</button>
        </div>

        {loading ? (
          <div className="loading-row"><Spinner /> Loading PYQ archive…</div>
        ) : pyqs.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>No PYQ papers found</div>
            <div style={{ fontSize: '0.84rem' }}>Upload B-Cert or C-Cert papers to build the archive.</div>
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="qbank-table" style={{ margin: 0, minWidth: 680 }}>
                <thead>
                  <tr>
                    <th style={{ width: 84 }}>Year</th>
                    <th>Paper Title</th>
                    <th style={{ width: 100 }}>Cert</th>
                    <th style={{ width: 200 }}>Files</th>
                    <th style={{ width: 100, textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedPYQs.map((p) => {
                    const paperLink = p.questionPaperUrl || p.paperUrl;
                    return (
                      <tr key={p._id}>
                        <td style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{p.year}</td>
                        <td style={{ fontWeight: 500, color: '#0f172a' }}>{p.title}</td>
                        <td>{certBadge(p.examType)}</td>
                        <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                          {paperLink && (
                            <a
                              href={paperLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--navy, #1a237e)', fontWeight: 600, textDecoration: 'none', marginRight: 12 }}
                            >
                              Paper PDF
                            </a>
                          )}
                          {p.answerKeyUrl ? (
                            <a
                              href={p.answerKeyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#15803d', fontWeight: 600, textDecoration: 'none' }}
                            >
                              Answer Key
                            </a>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>No Key</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            style={iconBtnStyle}
                            title="Edit / Attach Answer Key"
                            onClick={() => openEditPYQModal(p)}
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            style={{ ...iconBtnStyle, color: '#dc2626' }}
                            title="Delete Paper"
                            onClick={() => setDeleteTargetPYQ(p)}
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
              currentPage={pyqPage}
              totalItems={pyqs.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPyqPage}
            />
          </>
        )}
      </div>

      {/* ── Upload / Edit PYQ Modal ── */}
      {showUpload && (
        <Modal
          title={editingPYQ ? 'Edit PYQ Paper' : 'Upload PYQ Paper'}
          onClose={() => { setShowUpload(false); setEditingPYQ(null); }}
        >
          <form onSubmit={handleUpload}>
            <div style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ marginBottom: 8 }}>Certificate Exam *</label>
              <div className="upload-mode-toggle">
                <button
                  type="button"
                  className={`upload-mode-btn${form.examType === 'B' ? ' active' : ''}`}
                  onClick={() => setForm(prev => ({
                    ...prev,
                    examType: 'B',
                    title: editingPYQ ? prev.title : generatePYQTitle('B', prev.year),
                  }))}
                >
                  B-Certificate
                </button>
                <button
                  type="button"
                  className={`upload-mode-btn${form.examType === 'C' ? ' active' : ''}`}
                  onClick={() => setForm(prev => ({
                    ...prev,
                    examType: 'C',
                    title: editingPYQ ? prev.title : generatePYQTitle('C', prev.year),
                  }))}
                >
                  C-Certificate
                </button>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Examination Year *</label>
                <select
                  className="form-select"
                  value={form.year}
                  onChange={e => {
                    const yr = Number(e.target.value);
                    setForm(prev => ({
                      ...prev,
                      year: yr,
                      title: editingPYQ ? prev.title : generatePYQTitle(prev.examType, yr),
                    }));
                  }}
                >
                  {Array.from({ length: 12 }, (_, i) => CURRENT_PYQ_YEAR - i).map(yr => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>

              <div className="form-group full-width">
                <label className="form-label">Paper Title *</label>
                <input
                  className="form-input"
                  required
                  value={form.title}
                  onChange={e => setF('title', e.target.value)}
                  placeholder="e.g. 2026 B-Certificate Official Question Paper"
                />
              </div>
            </div>

            <div style={{ marginTop: 16, borderTop: '1px solid #e2e8f0', paddingTop: 16 }}>
              <label className="form-label" style={{ marginBottom: 8 }}>Files</label>
              <div className="upload-mode-toggle" style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  className={`upload-mode-btn${uploadMode === 'file' ? ' active' : ''}`}
                  onClick={() => setUploadMode('file')}
                >
                  Upload PDF
                </button>
                <button
                  type="button"
                  className={`upload-mode-btn${uploadMode === 'url' ? ' active' : ''}`}
                  onClick={() => setUploadMode('url')}
                >
                  External Link
                </button>
              </div>

              {uploadMode === 'file' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.84rem' }}>
                      1. Question Paper PDF {editingPYQ ? '(leave empty to keep existing)' : '*'}
                    </label>
                    {selectedPaperFile ? (
                      <div className="file-selected-box">
                        <div className="file-selected-left">
                          <div>
                            <div className="file-selected-name">{selectedPaperFile.name}</div>
                            <div className="file-selected-size">{formatBytes(selectedPaperFile.size)}</div>
                          </div>
                        </div>
                        <button type="button" className="btn-remove-file" onClick={() => setSelectedPaperFile(null)}>
                          Change
                        </button>
                      </div>
                    ) : (
                      <label className="file-dropzone" style={{ padding: '12px 16px' }}>
                        <input type="file" accept=".pdf" style={{ display: 'none' }} onChange={handlePaperFileChange} />
                        <div className="file-dropzone-text">Click to select Question Paper PDF</div>
                        <div className="file-dropzone-sub">PDF up to 25 MB</div>
                      </label>
                    )}
                  </div>

                  <div>
                    <label className="form-label" style={{ fontSize: '0.84rem' }}>
                      2. Answer Key PDF <span style={{ color: '#64748b', fontWeight: 'normal' }}>(Optional)</span>
                    </label>
                    {selectedKeyFile ? (
                      <div className="file-selected-box">
                        <div className="file-selected-left">
                          <div>
                            <div className="file-selected-name">{selectedKeyFile.name}</div>
                            <div className="file-selected-size">{formatBytes(selectedKeyFile.size)}</div>
                          </div>
                        </div>
                        <button type="button" className="btn-remove-file" onClick={() => setSelectedKeyFile(null)}>
                          Remove
                        </button>
                      </div>
                    ) : (
                      <label className="file-dropzone" style={{ padding: '12px 16px', background: '#f8fafc' }}>
                        <input type="file" accept=".pdf" style={{ display: 'none' }} onChange={handleKeyFileChange} />
                        <div className="file-dropzone-text" style={{ fontSize: '0.82rem' }}>
                          {editingPYQ?.answerKeyUrl ? 'Click to replace Answer Key PDF' : 'Click to attach Answer Key PDF'}
                        </div>
                      </label>
                    )}
                  </div>
                </div>
              ) : (
                <div className="form-grid">
                  <div className="form-group full-width">
                    <label className="form-label">Question Paper URL *</label>
                    <input
                      className="form-input"
                      type="url"
                      required={uploadMode === 'url'}
                      value={form.paperUrl}
                      onChange={e => setF('paperUrl', e.target.value)}
                      placeholder="https://drive.google.com/file/..."
                    />
                  </div>
                  <div className="form-group full-width">
                    <label className="form-label">Answer Key URL (Optional)</label>
                    <input
                      className="form-input"
                      type="url"
                      value={form.answerKeyUrl}
                      onChange={e => setF('answerKeyUrl', e.target.value)}
                      placeholder="https://..."
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer" style={{ marginTop: 20 }}>
              <button type="button" className="btn-secondary" onClick={() => { setShowUpload(false); setEditingPYQ(null); }}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? <><Spinner sm /> Saving…</> : editingPYQ ? 'Save Changes' : 'Upload Paper'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTargetPYQ && (
        <Modal title="Delete PYQ Paper" onClose={() => setDeleteTargetPYQ(null)}>
          <p style={{ fontSize: '0.88rem', color: '#334155', lineHeight: 1.5, marginTop: 0 }}>
            Remove <strong>{deleteTargetPYQ.title}</strong> from the archive?
          </p>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" disabled={deletingPYQ} onClick={() => setDeleteTargetPYQ(null)}>
              Cancel
            </button>
            <button type="button" className="btn-danger" disabled={deletingPYQ} onClick={handleConfirmDeletePYQ}>
              {deletingPYQ ? 'Deleting…' : 'Delete Paper'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  MAIN DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════
const TABS = [
  { id: 'resources', label: 'Syllabus' },
  { id: 'questions', label: 'Question Bank' },
  { id: 'tests', label: 'Tests' },
  { id: 'pyq', label: 'PYQ Archive' },
];

export default function LearningAdminDashboardView() {
  const [activeTab, setActiveTab] = useUrlTab('resources', [
    'resources',
    'questions',
    'tests',
    'pyq',
  ]);
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const res = await learningApi.getOverview();
      setOverview(res?.data || res || null);
    } catch {
      // non-critical
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleBanner = useCallback((type, msg) => {
    if (type === 'error') {
      setErrorMsg(msg);
      setSuccessMsg('');
    } else {
      setSuccessMsg(msg);
      setErrorMsg('');
      setTimeout(() => setSuccessMsg(''), 3000);
    }
  }, []);

  return (
    <div className="learning-admin-workspace">
      {/* Header Card */}
      <div className="card learning-demography-card" style={{ marginBottom: 18 }}>
        <div className="learning-demography-header">
          <h1 className="learning-demography-title">Learning &amp; Training</h1>
          <p className="learning-demography-subtext">
            Syllabus materials, question bank, mock and assessment tests, and previous-year papers across 3 Assam Bn SD &amp; 62 Assam Bn SW.
          </p>
        </div>
      </div>

      {/* Single Flat Summary Strip */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          marginBottom: 20,
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '14px 18px', borderRight: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Syllabus &amp; Files</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#0f172a', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {overviewLoading ? <Spinner sm /> : (overview?.totalResources ?? '—')}
          </div>
        </div>
        <div style={{ padding: '14px 18px', borderRight: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Question Bank</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#0f172a', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {overviewLoading ? <Spinner sm /> : (overview?.totalQuestions ?? '—')}
          </div>
        </div>
        <div style={{ padding: '14px 18px', borderRight: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Active Tests</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#15803d', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {overviewLoading ? <Spinner sm /> : (overview?.activeTests ?? '—')}
          </div>
        </div>
        <div style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>PYQ Papers</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#0f172a', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {overviewLoading ? <Spinner sm /> : (overview?.totalPYQs ?? '—')}
          </div>
        </div>
      </div>

      {/* Banners */}
      {errorMsg && <div className="error-banner">{errorMsg}</div>}
      {successMsg && <div className="action-banner">{successMsg}</div>}

      {/* Clean Emoji-Free Tabs */}
      <div className="learning-main-tabs">
        {TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            className={`learning-main-tab-btn${activeTab === tab.id ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'resources' && <ResourcesTab onBanner={handleBanner} onChanged={loadOverview} />}
      {activeTab === 'questions' && <QuestionBankTab onBanner={handleBanner} onChanged={loadOverview} />}
      {activeTab === 'tests' && <TestsTab onBanner={handleBanner} onChanged={loadOverview} />}
      {activeTab === 'pyq' && <PYQHubTab onBanner={handleBanner} onChanged={loadOverview} />}
    </div>
  );
}
