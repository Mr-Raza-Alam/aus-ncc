import { useState, useEffect, useCallback } from 'react';
import { learningApi } from '../services/learningApi';
import './LearningAdminDashboardView.css';

// ─── Constants & Official NCC Taxonomy ─────────────────────────────────────────
const NCC_COMMON_SUBJECTS = [
  { code: 'NCC_GEN', name: 'NCC General & Organisation' },
  { code: 'NAT_INT', name: 'National Integration & Awareness' },
  { code: 'DRILL', name: 'Foot Drill & Arms Drill' },
  { code: 'WEAPON', name: 'Weapon Training (WT)' },
  { code: 'LEAD', name: 'Personality Development & Leadership' },
  { code: 'DISASTER', name: 'Disaster Management & Civil Defense' },
  { code: 'SOCIAL', name: 'Social Service & Community Development' },
  { code: 'HEALTH', name: 'Health, Hygiene & First Aid' },
  { code: 'ADVENTURE', name: 'Adventure Training & Obstacle Course' },
  { code: 'ENVIR', name: 'Environment Awareness & Conservation' },
];

const NCC_SPECIALISED_SUBJECTS = [
  { code: 'ARMED_FORCES', name: 'Armed Forces & Military Structure' },
  { code: 'MAP_READING', name: 'Map Reading (MR)' },
  { code: 'FC_BC', name: 'Field Craft & Battle Craft (FC & BC)' },
  { code: 'INF_WEAPONS', name: 'Infantry Weapons & Equipment' },
  { code: 'MIL_HISTORY', name: 'Military History' },
  { code: 'COMMUNICATION', name: 'Field Communication & Radio' },
];

const ALL_NCC_SUBJECTS = [...NCC_COMMON_SUBJECTS, ...NCC_SPECIALISED_SUBJECTS];
const NCC_SUBJECTS = ALL_NCC_SUBJECTS.map(s => s.name);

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
function ResourcesTab({ onBanner }) {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all' | 'common' | 'specialised'
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [modalMode, setModalMode] = useState('study_material'); // 'syllabus' | 'study_material'
  const [uploadMode, setUploadMode] = useState('file'); // 'file' (upload from PC) | 'url' (external link)
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const EMPTY_FORM = {
    title: '',
    description: '',
    resourceType: 'study_material',
    isMasterSyllabus: false,
    subjectCode: 'NCC_GEN',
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await learningApi.getResources({
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        subjectCode: subjectFilter !== 'all' ? subjectFilter : undefined,
        targetYear: yearFilter !== 'all' ? yearFilter : undefined,
        search: search.trim() || undefined,
      });
      setResources(Array.isArray(data) ? data : data.data || []);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, subjectFilter, yearFilter, search, onBanner]);

  useEffect(() => { load(); }, [load]);

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete "${title || 'this resource'}"?`)) return;
    try {
      await learningApi.deleteResource(id);
      onBanner('success', 'Resource deleted successfully.');
      load();
    } catch (err) { onBanner('error', err.message); }
  };

  const [syllabusTargetInfo, setSyllabusTargetInfo] = useState({ year: '2', cert: 'B', label: 'B-Certificate (2nd Year)' });

  const openSyllabusModal = (cert = 'B', year = '2', label = 'B-Certificate (2nd Year)') => {
    setModalMode('syllabus');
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

  const openStudyMaterialModal = () => {
    setModalMode('study_material');
    setUploadMode('file');
    setSelectedFile(null);
    setForm({
      ...EMPTY_FORM,
      resourceType: 'study_material',
      isMasterSyllabus: false,
      subjectCode: 'WEAPON',
      title: '',
      topic: '',
      targetYear: 'all',
      targetCert: 'all',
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

      // 1. If file mode is active and user selected a local file, upload it first
      if (uploadMode === 'file') {
        if (!selectedFile && !form.fileUrl) {
          onBanner('error', 'Please choose a document or PDF file to upload.');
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
      } else {
        if (!form.fileUrl || !form.fileUrl.startsWith('http')) {
          onBanner('error', 'Please provide a valid external URL (starting with http:// or https://)');
          setSaving(false);
          return;
        }
      }

      // 2. Create the resource record in DB
      const payload = {
        ...form,
        resourceType: modalMode,
        isMasterSyllabus: modalMode === 'syllabus',
        fileUrl: finalFileUrl,
        fileName: finalFileName,
        fileSize: finalFileSize,
        fileType: finalFileType,
      };

      await learningApi.createResource(payload);
      onBanner('success', modalMode === 'syllabus' ? `Official ${syllabusTargetInfo.label} Syllabus uploaded!` : 'Study material uploaded successfully!');
      setShowUploadModal(false);
      setSelectedFile(null);
      setForm(EMPTY_FORM);
      load();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
      setUploadingFile(false);
    }
  };

  const setF = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  // Separate master syllabus from general study notes
  const syllabusList = resources.filter(r => r.isMasterSyllabus || r.resourceType === 'syllabus' || r.subjectCode === 'SYLLABUS');
  const studyMaterialsList = resources.filter(r => !r.isMasterSyllabus && r.resourceType !== 'syllabus' && r.subjectCode !== 'SYLLABUS');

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
              <h3 className="master-syllabus-heading">📜 Official DG NCC Revised Syllabus</h3>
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

      {/* ── 2. Subject Study Materials & Handbooks Section ─────────────── */}
      <div className="tab-section-header">
        <div>
          <h3 className="tab-section-title">📚 Subject Study Materials & Handbooks</h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Notes, firing tables, map reading guides & reference handbooks uploaded for cadet preparation.
          </p>
        </div>
        <button className="btn-primary" onClick={openStudyMaterialModal}>
          ⬆ Upload Subject Study Material
        </button>
      </div>

      {/* Category Pills (All vs Common vs Specialised) */}
      <div className="category-pill-group">
        <button
          className={`category-pill${categoryFilter === 'all' ? ' active' : ''}`}
          onClick={() => { setCategoryFilter('all'); setSubjectFilter('all'); }}>
          All Subjects ({studyMaterialsList.length})
        </button>
        <button
          className={`category-pill${categoryFilter === 'common' ? ' active' : ''}`}
          onClick={() => { setCategoryFilter('common'); setSubjectFilter('all'); }}>
          🛡️ Part I: Common Subjects
        </button>
        <button
          className={`category-pill${categoryFilter === 'specialised' ? ' active' : ''}`}
          onClick={() => { setCategoryFilter('specialised'); setSubjectFilter('all'); }}>
          🎖️ Part II: Specialised Army Wing
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="tab-toolbar" style={{ marginBottom: 20 }}>
        <input
          className="search-input"
          placeholder="🔍 Search notes, handbooks, topics…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        {/* Subject Dropdown */}
        <select
          className="filter-select"
          value={subjectFilter}
          onChange={e => setSubjectFilter(e.target.value)}>
          <option value="all">All Subjects Dropdown</option>
          {categoryFilter !== 'specialised' && (
            <optgroup label="Part I: Common Subjects">
              {NCC_COMMON_SUBJECTS.map(s => (
                <option key={s.code} value={s.code}>{s.name}</option>
              ))}
            </optgroup>
          )}
          {categoryFilter !== 'common' && (
            <optgroup label="Part II: Specialised Army Wing">
              {NCC_SPECIALISED_SUBJECTS.map(s => (
                <option key={s.code} value={s.code}>{s.name}</option>
              ))}
            </optgroup>
          )}
        </select>

        {/* Year Filter */}
        <select
          className="filter-select"
          value={yearFilter}
          onChange={e => setYearFilter(e.target.value)}>
          <option value="all">All Cadets (1st, 2nd, 3rd Yr)</option>
          <option value="1">1st Year Only</option>
          <option value="2">2nd Year (B-Cert)</option>
          <option value="3">3rd Year (C-Cert)</option>
        </select>
      </div>

      {/* Materials Grid */}
      {loading ? (
        <div className="loading-row"><Spinner /> Loading study resources…</div>
      ) : studyMaterialsList.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📚</div>
          <div className="empty-state-text">No study materials found under this filter.</div>
        </div>
      ) : (
        <div className="resources-grid">
          {studyMaterialsList.map(r => (
            <div key={r._id} className="resource-card">
              <div className="resource-card-top">
                <span className="resource-file-icon">{fileIcon(r.fileType)}</span>
                <div className="resource-info">
                  <p className="resource-title">{r.title}</p>
                  {r.topic && <p style={{ margin: '0 0 3px', fontSize: '0.78rem', color: '#1a237e', fontWeight: 600 }}>Topic: {r.topic}</p>}
                  {r.description && <p className="resource-desc">{r.description}</p>}
                </div>
              </div>
              <div className="resource-meta">
                <span className="badge badge-navy">{r.subjectName || r.subjectCode}</span>
                {r.targetYear && r.targetYear !== 'all' && (
                  <span className="badge badge-blue">Year {r.targetYear}</span>
                )}
                {r.targetCert && r.targetCert !== 'all' && certBadge(r.targetCert)}
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatBytes(r.fileSize)}</span>
                <span className="download-count">⬇ {r.downloadCount || 0}</span>
              </div>
              <div className="resource-actions">
                <a
                  href={r.fileUrl} target="_blank" rel="noopener noreferrer"
                  className="btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
                  👁 View
                </a>
                <a
                  href={r.fileUrl} download={r.fileName || 'study_notes.pdf'}
                  className="btn-icon" style={{ textDecoration: 'none' }}>
                  ⬇ Download
                </a>
                <button className="btn-danger" style={{ marginLeft: 'auto' }} onClick={() => handleDelete(r._id, r.title)}>
                  🗑 Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── 3. Ultra-Clean Upload Modal ──────────────────────────────────── */}
      {showUploadModal && (
        <Modal
          title={modalMode === 'syllabus' ? `📜 Upload ${syllabusTargetInfo.label} Syllabus` : '⬆ Upload Subject Study Material'}
          onClose={() => setShowUploadModal(false)}>
          <form onSubmit={handleUploadSubmit}>
            {modalMode === 'syllabus' ? (
              /* ── Form A: Ultra-Clean Syllabus Modal (Pre-locked, 2 fields only) ── */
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

                {/* File Attachment */}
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
                          <button
                            type="button"
                            className="btn-remove-file"
                            onClick={() => setSelectedFile(null)}>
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
                    <div>
                      <input
                        className="form-input"
                        type="url"
                        required={uploadMode === 'url'}
                        value={form.fileUrl}
                        onChange={e => setF('fileUrl', e.target.value)}
                        placeholder="https://drive.google.com/file/... or https://..."
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* ── Form B: Detailed Subject Study Material Form ── */
              <div className="form-grid">
                <div className="form-group full-width">
                  <label className="form-label">Document Title *</label>
                  <input
                    className="form-input"
                    required
                    value={form.title}
                    onChange={e => setF('title', e.target.value)}
                    placeholder="e.g. 7.62mm SLR Handling & Firing Manual"
                  />
                </div>

                <div className="form-group full-width">
                  <label className="form-label">NCC Subject *</label>
                  <select
                    className="form-select"
                    required
                    value={form.subjectCode}
                    onChange={e => setF('subjectCode', e.target.value)}>
                    <optgroup label="Part I: Common Subjects">
                      {NCC_COMMON_SUBJECTS.map(s => (
                        <option key={s.code} value={s.code}>{s.name}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Part II: Specialised Army Wing Subjects">
                      {NCC_SPECIALISED_SUBJECTS.map(s => (
                        <option key={s.code} value={s.code}>{s.name}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div className="form-group full-width">
                  <label className="form-label">Target Cadets / Examination</label>
                  <select
                    className="form-select"
                    value={
                      form.targetYear === '1' ? '1'
                      : form.targetYear === '2' ? '2'
                      : form.targetYear === '3' ? '3'
                      : 'all'
                    }
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '1') {
                        setForm(prev => ({ ...prev, targetYear: '1', targetCert: 'all' }));
                      } else if (val === '2') {
                        setForm(prev => ({ ...prev, targetYear: '2', targetCert: 'B' }));
                      } else if (val === '3') {
                        setForm(prev => ({ ...prev, targetYear: '3', targetCert: 'C' }));
                      } else {
                        setForm(prev => ({ ...prev, targetYear: 'all', targetCert: 'all' }));
                      }
                    }}>
                    <option value="all">All Cadets (1st, 2nd & 3rd Year)</option>
                    <option value="1">1st Year Cadets (Basic Induction Training)</option>
                    <option value="2">2nd Year Cadets (B-Certificate Examination)</option>
                    <option value="3">3rd Year Cadets (C-Certificate Examination)</option>
                  </select>
                </div>

                <div className="form-group full-width">
                  <label className="form-label">Topic / Chapter Name (Optional)</label>
                  <input
                    className="form-input"
                    value={form.topic}
                    onChange={e => setF('topic', e.target.value)}
                    placeholder="e.g. Chapter 4: Stripping, Assembling & Safety (or leave blank for full subject notes)"
                  />
                </div>

                <div className="form-group full-width" style={{ marginTop: 6 }}>
                  <label className="form-label">Attachment Source *</label>

                  <div className="upload-mode-toggle" style={{ marginBottom: 12 }}>
                    <button
                      type="button"
                      className={`upload-mode-btn${uploadMode === 'file' ? ' active' : ''}`}
                      onClick={() => setUploadMode('file')}>
                      📁 Upload Document from Computer
                    </button>
                    <button
                      type="button"
                      className={`upload-mode-btn${uploadMode === 'url' ? ' active' : ''}`}
                      onClick={() => setUploadMode('url')}>
                      🔗 Or Provide Google Drive / External Link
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
                                Size: {formatBytes(selectedFile.size)} • Ready to upload
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn-remove-file"
                            onClick={() => setSelectedFile(null)}>
                            ✕ Change File
                          </button>
                        </div>
                      ) : (
                        <label className="file-dropzone">
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.ppt,.pptx"
                            style={{ display: 'none' }}
                            onChange={handleFileChange}
                          />
                          <span className="file-dropzone-icon">📤</span>
                          <div className="file-dropzone-text">Click here to browse Document from your computer</div>
                          <div className="file-dropzone-sub">Supported formats: PDF, Word (.docx), PowerPoint (.pptx) up to 25 MB</div>
                        </label>
                      )}
                    </div>
                  ) : (
                    <div>
                      <input
                        className="form-input"
                        type="url"
                        required={uploadMode === 'url'}
                        value={form.fileUrl}
                        onChange={e => setF('fileUrl', e.target.value)}
                        placeholder="https://drive.google.com/file/... or https://..."
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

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
                  modalMode === 'syllabus' ? '📜 Publish Official Syllabus' : '⬆ Upload Study Material'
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

function QuestionBankTab({ onBanner }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('All');
  const [filterDiff, setFilterDiff] = useState('All');
  const [showManual, setShowManual] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [editQ, setEditQ] = useState(null);
  const [form, setForm] = useState(EMPTY_Q_FORM);
  const [saving, setSaving] = useState(false);

  // Bulk Import state
  const [bulkFormat, setBulkFormat] = useState('json'); // 'json' | 'csv'
  const [bulkInput, setBulkInput] = useState('');
  const [bulkFile, setBulkFile] = useState(null);
  const [importing, setImporting] = useState(false);

  // AI generator state
  const [availableResources, setAvailableResources] = useState([]);
  const [aiForm, setAiForm] = useState({
    resourceId: 'none',
    subject: NCC_SUBJECTS[0],
    cert: 'All',
    count: 5,
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResults, setAiResults] = useState([]);

  const openAIModal = async () => {
    setAiResults([]);
    setShowAI(true);
    try {
      const resData = await learningApi.getResources({ limit: 50 });
      setAvailableResources(safeArray(resData, 'resources'));
    } catch {
      // non-critical
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await learningApi.getQuestions({
        subjectCode: filterSubject !== 'All' ? filterSubject : undefined,
        difficulty: filterDiff !== 'All' ? filterDiff.toLowerCase() : undefined,
        search: search.trim() || undefined,
        limit: 100,
      });
      setQuestions(safeArray(data, 'questions'));
    } catch (err) { onBanner('error', err.message); }
    finally { setLoading(false); }
  }, [filterSubject, filterDiff, search, onBanner]);

  useEffect(() => { load(); }, [load]);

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

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this question?')) return;
    try {
      await learningApi.deleteQuestion(id);
      onBanner('success', 'Question deleted.');
      load();
    } catch (err) { onBanner('error', err.message); }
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
      subjectCode: ALL_NCC_SUBJECTS.find(s => s.name === form.subject)?.code || 'NCC_GEN',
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
    } catch (err) { onBanner('error', err.message); }
    finally { setSaving(false); }
  };

  const handleGenerate = async () => {
    setAiLoading(true);
    setAiResults([]);
    try {
      const selectedSubjCode = ALL_NCC_SUBJECTS.find(s => s.name === aiForm.subject)?.code || 'NCC_GEN';
      const data = await learningApi.generateAIQuestions({
        resourceId: aiForm.resourceId !== 'none' ? aiForm.resourceId : undefined,
        subjectCode: selectedSubjCode,
        targetCert: aiForm.cert === 'All' ? 'both' : aiForm.cert,
        count: aiForm.count,
      });
      const generatedList = Array.isArray(data) ? data : data.questions || [];
      setAiResults(generatedList);
      onBanner('success', data.message || `Generated & added ${generatedList.length} verified questions to bank!`);
      load();
    } catch (err) { onBanner('error', err.message); }
    finally { setAiLoading(false); }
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
        subject: 'Weapon Training (WT)',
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
        subject: 'Map Reading (MR)',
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
      '"What is the normal rate of fire of 7.62mm SLR?","10 rounds/min","20 rounds/min","30 rounds/min","60 rounds/min","B","Weapon Training (WT)","Medium",1,"Normal rate is 20 rds/min."\n' +
      '"What are the dimensions of Service Protractor Mark IV \'A\'?","4x1 in","5x1.5 in","6x2 in","8x3 in","C","Map Reading (MR)","Medium",1,"Measures 6 inches by 2 inches."';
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
        <div className="tab-toolbar" style={{ marginBottom: 0, flex: 1, flexWrap: 'wrap' }}>
          <input className="search-input" placeholder="🔍 Search questions…" value={search}
            onChange={e => setSearch(e.target.value)} />
          <select className="filter-select" value={filterSubject}
            onChange={e => setFilterSubject(e.target.value)}>
            <option value="All">All Subjects</option>
            {NCC_SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="filter-btn-group">
            {['All', ...DIFFICULTIES].map(d => (
              <button key={d} className={`filter-btn${filterDiff === d ? ' active' : ''}`}
                onClick={() => setFilterDiff(d)}>{d}</button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-primary" onClick={() => { setEditQ(null); setForm(EMPTY_Q_FORM); setShowManual(true); }}>
            ➕ Add Single MCQ
          </button>
          <button className="btn-secondary" onClick={() => setShowBulk(true)}>
            📁 Bulk Import (JSON/CSV)
          </button>
          <button className="btn-secondary" onClick={openAIModal}>
            ⚡ AI Question Generator
          </button>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="loading-row"><Spinner /> Loading questions…</div>
      ) : questions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🎯</div>
          <div className="empty-state-text">No questions yet in bank. Import in bulk, generate with AI, or add manually.</div>
        </div>
      ) : (
        <div className="qbank-table-wrap">
          <table className="qbank-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Question</th>
                <th>Subject</th>
                <th>Difficulty</th>
                <th>Ans</th>
                <th>Marks</th>
                <th>Cert</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q, i) => (
                <tr key={q._id}>
                  <td style={{ color: '#94a3b8', fontSize: '0.78rem' }}>{i + 1}</td>
                  <td>
                    <div className="q-preview">{q.questionText}</div>
                    {q.resourceTitle && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--navy, #1a237e)', marginTop: '2px', fontWeight: 600 }}>
                        📖 From: {q.resourceTitle}
                      </div>
                    )}
                  </td>
                  <td><span className="badge badge-navy" style={{ fontSize: '0.68rem' }}>{q.subjectName || q.subject || q.subjectCode}</span></td>
                  <td>{difficultyBadge(q.difficulty ? q.difficulty.charAt(0).toUpperCase() + q.difficulty.slice(1) : 'Medium')}</td>
                  <td><span className="badge badge-green">{q.correctOption || q.correctAnswer}</span></td>
                  <td style={{ fontWeight: 700 }}>{q.marks || 1}</td>
                  <td>{certBadge(q.targetCert || 'All')}</td>
                  <td>
                    <div className="action-cell">
                      <button className="btn-icon" onClick={() => openEdit(q)}>✏ Edit</button>
                      <button className="btn-danger" onClick={() => handleDelete(q._id)}>🗑</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

      {/* ── 3. AI Question Generator Modal ── */}
      {showAI && (
        <Modal title="⚡ AI Question Generator" large onClose={() => { setShowAI(false); setAiResults([]); }}>
          <div className="form-grid">
            {/* Source Study Material Selector */}
            <div className="form-group full-width">
              <label className="form-label">Source Study Material (Uploaded in Tab 1) *</label>
              <select
                className="form-select"
                value={aiForm.resourceId}
                onChange={e => {
                  const rId = e.target.value;
                  const chosenRes = availableResources.find(r => r._id === rId);
                  setAiForm(p => ({
                    ...p,
                    resourceId: rId,
                    subject: chosenRes?.subjectName || chosenRes?.subjectCode || p.subject,
                    cert: chosenRes?.targetCert && chosenRes.targetCert !== 'all' ? chosenRes.targetCert : p.cert,
                  }));
                }}>
                <option value="none">🌐 General DG NCC Syllabus Standards</option>
                {availableResources.length > 0 && (
                  <optgroup label="Uploaded Study Materials & Handbooks">
                    {availableResources.map(r => (
                      <option key={r._id} value={r._id}>
                        📄 {r.title} ({r.subjectName || r.subjectCode || 'General'})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <span style={{ fontSize: '0.76rem', color: '#1a237e', display: 'block', marginTop: 4, fontWeight: 600 }}>
                {aiForm.resourceId !== 'none'
                  ? `⚡ Questions will be extracted directly from "${availableResources.find(r => r._id === aiForm.resourceId)?.title}".`
                  : '⚡ Questions will be generated from the official DG NCC syllabus standard.'}
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Subject</label>
              <select className="form-select" value={aiForm.subject}
                disabled={aiForm.resourceId !== 'none'}
                onChange={e => setAiForm(p => ({ ...p, subject: e.target.value }))}>
                {NCC_SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Target Certificate</label>
              <select className="form-select" value={aiForm.cert}
                disabled={aiForm.resourceId !== 'none'}
                onChange={e => setAiForm(p => ({ ...p, cert: e.target.value }))}>
                {CERT_OPTIONS.map(c => <option key={c} value={c}>{c === 'All' ? 'All (B & C)' : `${c}-Cert`}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Number of Questions (1–10)</label>
              <input className="form-input" type="number" min="1" max="10"
                value={aiForm.count}
                onChange={e => setAiForm(p => ({ ...p, count: Number(e.target.value) }))} />
            </div>
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>
            <button className="btn-primary" onClick={handleGenerate} disabled={aiLoading}>
              {aiLoading ? <><Spinner sm /> Generating…</> : '⚡ Generate Questions'}
            </button>
          </div>
          {aiResults.length > 0 && (
            <>
              <div style={{ marginTop: 20 }}>
                <div style={{ fontWeight: 700, color: '#16a34a', marginBottom: 10, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>✓</span>
                  <span>Generated and added {aiResults.length} question{aiResults.length !== 1 ? 's' : ''} to Bank:</span>
                </div>
                <div className="ai-generated-list">
                  {aiResults.map((q, i) => (
                    <div key={i} className="ai-question-preview">
                      <div className="q-text">{i + 1}. {q.questionText}</div>
                      {q.options && (
                        <div className="q-options">
                          {Array.isArray(q.options)
                            ? q.options.map(o => (
                              <span key={o.id} style={{ marginRight: 12 }}>{o.id}. {o.text}</span>
                            ))
                            : Object.entries(q.options).map(([k, v]) => (
                              <span key={k} style={{ marginRight: 12 }}>{k}. {v}</span>
                            ))}
                        </div>
                      )}
                      <div className="q-answer">✓ Correct Answer: {q.correctOption || q.correctAnswer}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setShowAI(false);
                    setAiResults([]);
                    load();
                  }}>
                  ✓ Done & View in Bank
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
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  TAB 3 — Mock & Unit Tests Manager
// ═══════════════════════════════════════════════════════════════════════════════
const CLUSTER_PRESETS = [
  {
    label: '⚡ Drill & Weaponry',
    codes: ['DRILL', 'WEAPON', 'FC_BC'],
    desc: 'Foot Drill, WT & Field Craft',
  },
  {
    label: '🧭 Tactical & Field Ops',
    codes: ['MAP_READING', 'INF_WEAPONS', 'MIL_HISTORY'],
    desc: 'Map Reading, Weapons & Military History',
  },
  {
    label: '🎖️ Leadership & General',
    codes: ['NCC_GEN', 'NAT_INT', 'LEAD', 'DISASTER'],
    desc: 'NCC General, Leadership, Integration & Disaster',
  },
  {
    label: '🏥 Social & Health',
    codes: ['HEALTH', 'SOCIAL', 'ADVENTURE', 'ENVIR'],
    desc: 'Health, Community, Adventure & Environment',
  },
];

const EMPTY_TEST_FORM = {
  title: 'B-Certificate Assessment Test: Foot Drill, Weapon Training (WT) & FC/BC',
  type: 'unit_test', // 'mock' (self-paced) | 'unit_test' (scheduled official)
  targetBatch: '2', // 'all' | '1' | '2' | '3'
  targetYear: '2',
  targetCert: 'B',
  scopeMode: 'cluster', // 'full' | 'cluster' | 'single'
  selectedSubjects: ['DRILL', 'WEAPON', 'FC_BC'], // default multi-subject cluster
  subjectScope: 'cluster', // 'all' | 'cluster' | single subjectCode
  duration: 45,
  passPercent: 50,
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
  const batchLabel = targetBatch === '3' ? 'C-Certificate' : targetBatch === '2' ? 'B-Certificate' : targetBatch === '1' ? '1st Year' : 'General NCC';
  const typeLabel = type === 'mock' ? 'Mock Test' : 'Assessment Test';

  if (scopeMode === 'full') {
    return `${batchLabel} Full Syllabus ${typeLabel}`;
  }

  if (scopeMode === 'cluster') {
    if (!selectedSubjects || selectedSubjects.length === 0) {
      return `${batchLabel} Modular Cluster ${typeLabel}`;
    }
    const names = selectedSubjects
      .map(code => {
        const s = ALL_NCC_SUBJECTS.find(sub => sub.code === code);
        return s ? s.name.split(' (')[0] : code;
      })
      .filter(Boolean);

    if (names.length <= 3) {
      return `${batchLabel} ${typeLabel}: ${names.join(' & ')}`;
    }
    return `${batchLabel} Modular Cluster (${names.length} Subjects) ${typeLabel}`;
  }

  // Single subject
  const subjObj = ALL_NCC_SUBJECTS.find(s => s.code === singleSubjectCode);
  const subjName = subjObj ? subjObj.name.split(' (')[0] : (singleSubjectCode || 'Subject');
  return `${batchLabel} ${subjName} ${typeLabel}`;
}

function TestsTab({ onBanner }) {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await learningApi.getTests();
      setTests(Array.isArray(data) ? data : data.data || data.tests || []);
    } catch (err) { onBanner('error', err.message); }
    finally { setLoading(false); }
  }, [onBanner]);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditTest(null);
    setForm(EMPTY_TEST_FORM);
    setSelectedQIds([]);
    setShowClusterPicker(false);
    setShowCreate(true);
    loadBankQuestions();
  };

  const openEdit = (t) => {
    setEditTest(t);
    setShowClusterPicker(false);
    const yr = t.targetYear || '2';
    const isCluster = (t.subjectCodes && t.subjectCodes.length > 1) || t.scopeMode === 'cluster';
    const isSingle = (t.subjectCodes && t.subjectCodes.length === 1) || (t.subjectCode && t.subjectCode !== 'all' && t.subjectCode !== 'cluster');
    const scopeMode = isCluster ? 'cluster' : (isSingle ? 'single' : 'full');
    const selectedSubjects = t.subjectCodes && t.subjectCodes.length > 0
      ? t.subjectCodes
      : (isSingle ? [t.subjectCode] : ['DRILL', 'WEAPON', 'FC_BC']);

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
      startDate: t.schedule?.startDate ? new Date(t.schedule.startDate).toISOString().slice(0, 16) : (t.startDate?.slice(0, 16) || ''),
      endDate: t.schedule?.endDate ? new Date(t.schedule.endDate).toISOString().slice(0, 16) : (t.endDate?.slice(0, 16) || ''),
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

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete "${title || 'this test'}" and its submissions?`)) return;
    try {
      await learningApi.deleteTest(id);
      onBanner('success', 'Test deleted.');
      load();
    } catch (err) { onBanner('error', err.message); }
  };

  const openGradebook = async (t) => {
    setGradebookTest(t);
    setSubLoading(true);
    try {
      const data = await learningApi.getTestSubmissions(t._id);
      setSubmissions(Array.isArray(data) ? data : data.submissions || data.data || []);
    } catch (err) { onBanner('error', err.message); }
    finally { setSubLoading(false); }
  };

  const handleSaveTest = async (e) => {
    e.preventDefault();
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
        const count = Number(form.aiCount) || 15;
        const targetCodes = chosenCodes.length > 0 ? chosenCodes : ['NCC_GEN'];
        const perSubject = Math.max(1, Math.ceil(count / targetCodes.length));
        let allGenerated = [];

        for (const code of targetCodes) {
          if (allGenerated.length >= count) break;
          const aiRes = await learningApi.generateAIQuestions({
            count: Math.min(perSubject, count - allGenerated.length),
            targetCert: form.targetCert === 'both' ? 'both' : form.targetCert,
            subjectCode: code,
          });
          const list = Array.isArray(aiRes) ? aiRes : aiRes.questions || aiRes.data || [];
          allGenerated.push(...list);
        }

        if (allGenerated.length > 0) {
          finalQuestionIds = allGenerated.map(q => q._id);
        } else {
          autoPopulateCount = count;
        }
      } else if (form.questionSource === 'manual_select') {
        if (selectedQIds.length === 0) {
          onBanner('error', 'Please select at least 1 question from the list.');
          setSaving(false);
          return;
        }
        finalQuestionIds = selectedQIds;
      } else {
        // Auto-pick from question bank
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
        startDate: form.type === 'unit_test' && form.startDate ? form.startDate : undefined,
        endDate: form.type === 'unit_test' && form.endDate ? form.endDate : undefined,
        status: form.status,
        antiCheat: {
          shuffleQuestions: form.shuffleQuestions,
          shuffleOptions: form.shuffleOptions,
          maxTabSwitches: Number(form.maxTabSwitches),
          autoSubmitOnExpiry: form.autoSubmitOnExpiry,
        },
        autoPopulateCount,
        questionIds: finalQuestionIds,
        questions: finalQuestions,
      };

      if (editTest) {
        await learningApi.updateTest(editTest._id, payload);
        onBanner('success', 'Test updated successfully!');
      } else {
        await learningApi.createTest(payload);
        onBanner('success', form.type === 'mock' ? 'Self-Paced Mock Test published for cadets!' : 'Official Unit Test scheduled under surveillance!');
      }

      setShowCreate(false);
      setEditTest(null);
      load();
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
    <div>
      <div className="tab-section-header">
        <div>
          <h3 className="tab-section-title">⏱️ Mock & Scheduled Tests Manager</h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Schedule internal assessments, setup anti-cheat surveillance, and manage cadet gradebooks.
          </p>
        </div>
        <button className="btn-primary" onClick={openCreate}>➕ Create Test</button>
      </div>

      {loading ? (
        <div className="loading-row"><Spinner /> Loading tests…</div>
      ) : tests.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">⏱</div>
          <div className="empty-state-text">No tests created yet under this registry.</div>
        </div>
      ) : (
        <div className="tests-list">
          {tests.map(t => (
            <div key={t._id} className="test-row-card">
              <div className="test-row-info">
                <div className="test-row-title">{t.title}</div>
                <div className="test-row-meta">
                  <span className={`badge ${t.type === 'mock' || t.type === 'mock_test' ? 'badge-purple' : 'badge-blue'}`}>
                    {t.type === 'mock' || t.type === 'mock_test' ? '🎯 Mock Test' : '⏱️ Assessment Test'}
                  </span>
                  {t.subjectCodes && t.subjectCodes.length > 1 ? (
                    <span className="badge badge-purple" title={t.subjectName} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      🎯 Cluster ({t.subjectCodes.length} Subjects)
                    </span>
                  ) : t.subjectCode && t.subjectCode !== 'all' ? (
                    <span className="badge badge-navy">
                      {t.subjectName || t.subjectCode}
                    </span>
                  ) : (
                    <span className="badge badge-navy">🌐 Full Syllabus</span>
                  )}
                  {certBadge(t.targetCert || 'both')}
                  {t.targetYear && t.targetYear !== 'all' && (
                    <span className="badge badge-navy">Year {t.targetYear}</span>
                  )}
                  <span>📋 {t.questions?.length || t.totalMarks ? `${t.questions?.length || t.totalMarks} Marks` : '50 Marks'}</span>
                  <span>⏱ {t.durationMinutes || t.duration || 60} mins</span>
                  {t.type === 'unit_test' && t.schedule?.startDate ? (
                    <span>📅 {new Date(t.schedule.startDate).toLocaleDateString()}</span>
                  ) : (
                    <span style={{ color: '#16a34a', fontWeight: 600 }}>🟢 24x7 Open</span>
                  )}
                  {statusBadge(t.status)}
                </div>
              </div>
              <div className="test-row-actions">
                <button
                  className="btn-secondary"
                  style={{ fontSize: '0.78rem', padding: '6px 12px' }}
                  onClick={() => openGradebook(t)}>
                  📊 Gradebook
                </button>
                <button className="btn-icon" onClick={() => openEdit(t)}>✏ Edit</button>
                <button className="btn-danger" onClick={() => handleDelete(t._id, t.title)}>🗑</button>
              </div>
            </div>
          ))}
        </div>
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
                      title: generateTestSuggestedTitle('mock', prev.targetBatch, prev.subjectScope),
                    }));
                  }}>
                  🎯 Mock Test
                </button>
                <button
                  type="button"
                  className={`upload-mode-btn${form.type === 'unit_test' ? ' active' : ''}`}
                  onClick={() => {
                    setForm(prev => ({
                      ...prev,
                      type: 'unit_test',
                      title: generateTestSuggestedTitle('unit_test', prev.targetBatch, prev.subjectScope),
                    }));
                  }}>
                  ⏱️ Assessment Test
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

              {/* Subject Scope Architecture (3 Modes: Modular Cluster, Full Syllabus, Single Subject) */}
              <div className="form-group full-width" style={{ marginTop: 6, marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                  <label className="form-label" style={{ margin: 0, fontWeight: 700 }}>
                    Syllabus Scope &amp; Subject Selection *
                  </label>
                  {form.scopeMode === 'cluster' && (
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy, #1a237e)', background: '#eef2ff', padding: '3px 10px', borderRadius: 4 }}>
                      Selected: {form.selectedSubjects.length} of {ALL_NCC_SUBJECTS.length} Subjects
                    </span>
                  )}
                </div>

                {/* 3 Scope Mode Tabs */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, marginBottom: 12 }}>
                  <button
                    type="button"
                    className={`category-pill${form.scopeMode === 'cluster' ? ' active' : ''}`}
                    style={{ textAlign: 'center', padding: '9px 12px', fontSize: '0.82rem', borderRadius: 8, border: '1.5px solid', fontWeight: 600 }}
                    onClick={() => {
                      const curSelected = form.selectedSubjects?.length ? form.selectedSubjects : ['DRILL', 'WEAPON', 'FC_BC'];
                      setForm(prev => ({
                        ...prev,
                        scopeMode: 'cluster',
                        selectedSubjects: curSelected,
                        subjectScope: 'cluster',
                        title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', curSelected),
                      }));
                    }}>
                    🎯 Modular Cluster (Multi-Select)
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
                    🌐 Full Syllabus (All 15 Subjects)
                  </button>

                  <button
                    type="button"
                    className={`category-pill${form.scopeMode === 'single' ? ' active' : ''}`}
                    style={{ textAlign: 'center', padding: '9px 12px', fontSize: '0.82rem', borderRadius: 8, border: '1.5px solid', fontWeight: 600 }}
                    onClick={() => {
                      const singleCode = form.selectedSubjects?.[0] || 'WEAPON';
                      setForm(prev => ({
                        ...prev,
                        scopeMode: 'single',
                        subjectScope: singleCode,
                        title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'single', [], singleCode),
                      }));
                    }}>
                    📖 Single Subject Focus
                  </button>
                </div>

                {/* Mode 1: Modular Cluster (CTO Sir's Feature) */}
                {form.scopeMode === 'cluster' && (
                  <div style={{ background: '#f8fafc', border: '1.5px solid #cbd5e1', borderRadius: 8, padding: '10px 14px' }}>
                    {/* Compact Summary Header Bar */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
                          🎯 Active Cluster ({form.selectedSubjects.length} Subjects):
                        </span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {form.selectedSubjects.length === 0 ? (
                            <span style={{ fontSize: '0.78rem', color: '#b91c1c', fontWeight: 600 }}>
                              ⚠️ None selected — click button to choose subjects
                            </span>
                          ) : (
                            form.selectedSubjects.map(code => {
                              const s = ALL_NCC_SUBJECTS.find(sub => sub.code === code);
                              const isCommon = NCC_COMMON_SUBJECTS.some(sub => sub.code === code);
                              return (
                                <span
                                  key={code}
                                  className={isCommon ? 'badge badge-blue' : 'badge badge-purple'}
                                  style={{ fontSize: '0.72rem', padding: '2px 8px' }}>
                                  {s ? s.name.split(' (')[0] : code}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Toggle / Hit Button */}
                      <button
                        type="button"
                        className={showClusterPicker ? 'btn-secondary' : 'btn-primary'}
                        style={{ fontSize: '0.78rem', padding: '5px 12px', borderRadius: 6 }}
                        onClick={() => setShowClusterPicker(prev => !prev)}>
                        {showClusterPicker ? '▲ Hide Subject Options' : '▼ Choose / Edit Subjects ▾'}
                      </button>
                    </div>

                    {/* Expandable Subject Selection Drawer (Only appears when Admin hits the button!) */}
                    {showClusterPicker && (
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
                        {/* Quick Presets Strip */}
                        <div style={{ marginBottom: 12 }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                            ⚡ 1-Click Fast Presets:
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                            {CLUSTER_PRESETS.map((p, pIdx) => (
                              <button
                                key={pIdx}
                                type="button"
                                className="btn-icon"
                                style={{ fontSize: '0.74rem', padding: '4px 10px', background: '#fff', borderRadius: 6 }}
                                onClick={() => {
                                  setForm(prev => ({
                                    ...prev,
                                    selectedSubjects: p.codes,
                                    title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', p.codes),
                                  }));
                                }}>
                                {p.label}
                              </button>
                            ))}
                            <button
                              type="button"
                              className="btn-icon"
                              style={{ fontSize: '0.74rem', padding: '4px 10px', color: '#c62828', borderColor: '#fca5a5' }}
                              onClick={() => {
                                setForm(prev => ({
                                  ...prev,
                                  selectedSubjects: [],
                                  title: generateTestSuggestedTitle(prev.type, prev.targetBatch, 'cluster', []),
                                }));
                              }}>
                              🧹 Clear Selection
                            </button>
                          </div>
                        </div>

                        {/* Part I: Common Subjects */}
                        <div style={{ marginBottom: 12 }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--navy, #1a237e)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>📘 Part I: Common Subjects (10)</span>
                            <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 500 }}>
                              ({form.selectedSubjects.filter(code => NCC_COMMON_SUBJECTS.some(s => s.code === code)).length} selected)
                            </span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 }}>
                            {NCC_COMMON_SUBJECTS.map(subj => {
                              const isChecked = form.selectedSubjects.includes(subj.code);
                              return (
                                <label
                                  key={subj.code}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    padding: '5px 8px',
                                    borderRadius: 6,
                                    border: isChecked ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                                    background: isChecked ? '#eff6ff' : '#ffffff',
                                    cursor: 'pointer',
                                    fontSize: '0.76rem',
                                    color: isChecked ? '#1e40af' : '#334155',
                                    fontWeight: isChecked ? 600 : 400,
                                    transition: 'all 0.15s ease',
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
                        <div style={{ marginBottom: 12 }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#9d174d', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>🎖️ Part II: Specialised Army Wing (5)</span>
                            <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 500 }}>
                              ({form.selectedSubjects.filter(code => NCC_SPECIALISED_SUBJECTS.some(s => s.code === code)).length} selected)
                            </span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 }}>
                            {NCC_SPECIALISED_SUBJECTS.map(subj => {
                              const isChecked = form.selectedSubjects.includes(subj.code);
                              return (
                                <label
                                  key={subj.code}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    padding: '5px 8px',
                                    borderRadius: 6,
                                    border: isChecked ? '1.5px solid #db2777' : '1px solid #e2e8f0',
                                    background: isChecked ? '#fdf2f8' : '#ffffff',
                                    cursor: 'pointer',
                                    fontSize: '0.76rem',
                                    color: isChecked ? '#9d174d' : '#334155',
                                    fontWeight: isChecked ? 600 : 400,
                                    transition: 'all 0.15s ease',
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

                        {/* Close / Done Bar */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 6 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ fontSize: '0.76rem', padding: '4px 14px' }}
                            onClick={() => setShowClusterPicker(false)}>
                            ✓ Done Selecting ({form.selectedSubjects.length} Chosen)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Mode 2: Full Syllabus */}
                {form.scopeMode === 'full' && (
                  <div style={{ background: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: 8, padding: '12px 16px', fontSize: '0.82rem', color: '#166534', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: '1.3rem' }}>🌐</span>
                    <span>
                      <strong>Comprehensive Directorate Mock:</strong> Questions will be selected evenly across all 15 Common &amp; Specialised subjects, replicating the official B/C Certificate Directorate Board Examination paper.
                    </span>
                  </div>
                )}

                {/* Mode 3: Single Subject Focus */}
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
                  <div className="form-group">
                    <label className="form-label">Exam Window Start Date & Time *</label>
                    <input
                      className="form-input"
                      type="datetime-local"
                      required={form.type === 'unit_test'}
                      value={form.startDate}
                      onChange={e => setF('startDate', e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Exam Window End Date & Time *</label>
                    <input
                      className="form-input"
                      type="datetime-local"
                      required={form.type === 'unit_test'}
                      value={form.endDate}
                      onChange={e => setF('endDate', e.target.value)}
                    />
                  </div>
                  <div className="form-group full-width" style={{ margin: '-6px 0 10px', fontSize: '0.78rem', color: '#1a237e' }}>
                    🕒 Cadets can only attempt this unit test between the Start and End dates specified above.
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
                📋 Questions Source
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', marginBottom: 14 }}>
                <div
                  className={`category-pill${form.questionSource === 'bank_auto' ? ' active' : ''}`}
                  style={{ textAlign: 'center', padding: '10px 14px', borderRadius: '8px', cursor: 'pointer' }}
                  onClick={() => setF('questionSource', 'bank_auto')}>
                  🎲 Auto-Pick from Bank
                </div>
                <div
                  className={`category-pill${form.questionSource === 'ai_generate' ? ' active' : ''}`}
                  style={{ textAlign: 'center', padding: '10px 14px', borderRadius: '8px', cursor: 'pointer' }}
                  onClick={() => setF('questionSource', 'ai_generate')}>
                  🤖 Generate with AI
                </div>
                <div
                  className={`category-pill${form.questionSource === 'manual_select' ? ' active' : ''}`}
                  style={{ textAlign: 'center', padding: '10px 14px', borderRadius: '8px', cursor: 'pointer' }}
                  onClick={() => { setF('questionSource', 'manual_select'); loadBankQuestions(); }}>
                  ☑️ Select Manually from Bank
                </div>
              </div>

              {/* Mode A: Auto-pick */}
              {form.questionSource === 'bank_auto' && (
                <div style={{ background: '#f8fafc', padding: '14px 16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <label className="form-label">Number of Questions to Auto-Select</label>
                  <input
                    className="form-input"
                    type="number"
                    min="5"
                    max="100"
                    value={form.autoCount}
                    style={{ maxWidth: 140 }}
                    onChange={e => setF('autoCount', e.target.value)}
                  />
                  <span style={{ fontSize: '0.78rem', color: '#1a237e', display: 'block', marginTop: 6, fontWeight: 600 }}>
                    {form.scopeMode === 'full'
                      ? `🎲 Auto-pulls a balanced mix across all 15 subjects matching ${form.targetCert === 'both' ? 'All Cadets' : `${form.targetCert}-Cert`}.`
                      : form.scopeMode === 'cluster'
                      ? `🎯 Auto-pulls a balanced distribution (~${Math.max(1, Math.round((Number(form.autoCount) || 20) / Math.max(1, form.selectedSubjects.length)))} questions per subject) across your ${form.selectedSubjects.length} selected subjects.`
                      : `🎲 Auto-pulls questions strictly from ${ALL_NCC_SUBJECTS.find(s => s.code === form.subjectScope)?.name || form.subjectScope}.`}
                  </span>
                </div>
              )}

              {/* Mode B: AI Generate */}
              {form.questionSource === 'ai_generate' && (
                <div style={{ background: '#fffbeb', padding: '14px 16px', borderRadius: '8px', border: '1.5px solid #fde68a' }}>
                  <label className="form-label" style={{ color: '#92400e' }}>
                    Number of Authentic NCC Questions to Generate with AI
                  </label>
                  <input
                    className="form-input"
                    type="number"
                    min="5"
                    max="50"
                    value={form.aiCount}
                    style={{ maxWidth: 140 }}
                    onChange={e => setF('aiCount', e.target.value)}
                  />
                  <span style={{ fontSize: '0.78rem', color: '#b45309', display: 'block', marginTop: 6 }}>
                    {form.scopeMode === 'full'
                      ? '⚡ AI generates official DG NCC curriculum questions covering Drill, WT, Map Reading & Leadership.'
                      : form.scopeMode === 'cluster'
                      ? `⚡ AI generates questions distributed across your ${form.selectedSubjects.length} selected subjects.`
                      : `⚡ AI generates official curriculum questions specifically for ${ALL_NCC_SUBJECTS.find(s => s.code === form.subjectScope)?.name || form.subjectScope}.`}
                  </span>
                </div>
              )}

              {/* Mode C: Manual Select */}
              {form.questionSource === 'manual_select' && (() => {
                const filteredQuestions = form.scopeMode === 'full'
                  ? bankQuestions
                  : form.scopeMode === 'cluster'
                  ? bankQuestions.filter(q => form.selectedSubjects.includes(q.subjectCode))
                  : bankQuestions.filter(q => q.subjectCode === form.subjectScope);

                const activeSubjName = form.scopeMode === 'cluster'
                  ? `${form.selectedSubjects.length} Selected Subjects`
                  : ALL_NCC_SUBJECTS.find(s => s.code === form.subjectScope)?.name;

                return (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                      <label className="form-label" style={{ margin: 0 }}>
                        Select Questions from Bank ({selectedQIds.length} chosen
                        {form.scopeMode === 'cluster'
                          ? ` • Filtered by ${form.selectedSubjects.length} chosen subjects`
                          : form.subjectScope !== 'all' ? ` • Filtered: ${activeSubjName || form.subjectScope}` : ' • All Subjects'})
                      </label>
                      <button
                        type="button"
                        className="btn-icon"
                        style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                        onClick={loadBankQuestions}>
                        🔄 Refresh Bank
                      </button>
                    </div>
                    <div className="question-picker-list" style={{ maxHeight: 220, overflowY: 'auto', border: '1.5px solid #cbd5e1', borderRadius: '8px', padding: '4px' }}>
                      {(!Array.isArray(filteredQuestions) || filteredQuestions.length === 0) ? (
                        <div style={{ color: '#64748b', fontSize: '0.85rem', padding: '16px', textAlign: 'center' }}>
                          {form.subjectScope !== 'all'
                            ? `No questions found for ${activeSubjName || form.subjectScope} in bank yet. Try "AI Generate" or add them in Tab 2.`
                            : 'No questions found in bank yet. You can create questions in Tab 2 or use "Auto-Pick" / "AI Generate".'}
                        </div>
                      ) : (
                        filteredQuestions.map(q => (
                          <div
                            key={q._id}
                            className="question-picker-item"
                            style={{
                              padding: '8px 10px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              cursor: 'pointer',
                              borderBottom: '1px solid #f1f5f9',
                              background: selectedQIds.includes(q._id) ? '#eff6ff' : 'transparent',
                            }}
                            onClick={() => toggleQId(q._id)}>
                            <input type="checkbox" readOnly checked={selectedQIds.includes(q._id)} />
                            <span className="question-picker-text" style={{ fontSize: '0.84rem', color: '#1e293b' }}>
                              <strong style={{ color: 'var(--navy, #1a237e)' }}>[{q.subjectName || q.subjectCode || 'NCC'}]</strong> {q.questionText?.slice(0, 95)}…
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()}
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
                  <div className="form-toggle-desc">Records violation flags in gradebook; auto-submits on limit breach</div>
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

      {/* Gradebook Modal */}
      {gradebookTest && (
        <Modal title={`📊 Official Gradebook — ${gradebookTest.title}`} large
          onClose={() => { setGradebookTest(null); setSubmissions([]); }}>
          {subLoading ? (
            <div className="loading-row"><Spinner /> Loading submissions…</div>
          ) : submissions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📋</div>
              <div className="empty-state-text">No submissions yet.</div>
            </div>
          ) : (
            <div className="submissions-table-wrap">
              <table className="submissions-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Cadet Name</th>
                    <th>Reg No</th>
                    <th>Score</th>
                    <th>%</th>
                    <th>Result</th>
                    <th>Tab Switches</th>
                    <th>Submitted At</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((s, i) => {
                    const pct = s.total ? Math.round((s.score / s.total) * 100) : 0;
                    const passed = pct >= (gradebookTest.passPercent || 50);
                    return (
                      <tr key={s._id}>
                        <td style={{ color: '#94a3b8' }}>{i + 1}</td>
                        <td style={{ fontWeight: 600 }}>{s.cadetName || s.cadet?.name || '—'}</td>
                        <td style={{ fontFamily: 'monospace' }}>{s.regNo || s.cadet?.regNo || '—'}</td>
                        <td><strong>{s.score}</strong>/{s.total}</td>
                        <td>{pct}%</td>
                        <td>
                          <span className={`badge ${passed ? 'badge-green' : 'badge-red'}`}>
                            {passed ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                        <td>{s.tabSwitches ?? '—'}</td>
                        <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                          {s.submittedAt ? new Date(s.submittedAt).toLocaleString() : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="modal-footer">
            <button className="btn-secondary" onClick={() => { setGradebookTest(null); setSubmissions([]); }}>Close</button>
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

function PYQHubTab({ onBanner }) {
  const [pyqs, setPyqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCert, setFilterCert] = useState('All');
  const [filterYear, setFilterYear] = useState('All');
  const [showUpload, setShowUpload] = useState(false);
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

  const openUploadModal = () => {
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

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete "${title || 'this PYQ paper'}"?`)) return;
    try {
      await learningApi.deletePYQ(id);
      onBanner('success', 'PYQ paper deleted.');
      load();
    } catch (err) { onBanner('error', err.message); }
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

      await learningApi.createPYQ({
        title: form.title.trim(),
        examType: form.examType,
        year: Number(form.year),
        directorate: 'NER Directorate',
        questionPaperUrl: finalPaperUrl,
        answerKeyUrl: finalKeyUrl || '',
        totalMarks: Number(form.totalMarks) || 350,
        timeAllowedHours: Number(form.timeAllowed) || 3,
      });

      onBanner('success', `${form.examType}-Certificate Question Paper published successfully!`);
      setShowUpload(false);
      setSelectedPaperFile(null);
      setSelectedKeyFile(null);
      setForm(EMPTY_PYQ_FORM);
      load();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const setF = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  return (
    <div>
      <div className="tab-section-header">
        <div className="tab-toolbar" style={{ marginBottom: 0, flex: 1 }}>
          <div className="filter-btn-group">
            {['All', 'B', 'C'].map(c => (
              <button key={c} className={`filter-btn${filterCert === c ? ' active' : ''}`}
                onClick={() => setFilterCert(c)}>
                {c === 'All' ? 'All Certs' : `${c}-Cert`}
              </button>
            ))}
          </div>
          <select className="filter-select" value={filterYear} onChange={e => setFilterYear(e.target.value)}>
            {yearOptions.map(y => <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>)}
          </select>
        </div>
        <button className="btn-primary" onClick={openUploadModal}>⬆ Upload PYQ Paper</button>
      </div>

      {loading ? (
        <div className="loading-row"><Spinner /> Loading PYQ papers…</div>
      ) : pyqs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🎖</div>
          <div className="empty-state-text">No PYQ papers uploaded yet for this filter.</div>
        </div>
      ) : (
        <div className="pyq-grid">
          {pyqs.map(p => (
            <div key={p._id} className="pyq-card">
              <div className="pyq-card-header">
                <h4 className="pyq-title">{p.title}</h4>
                {certBadge(p.examType)}
              </div>
              <div className="pyq-meta">
                <span className="pyq-meta-item">📅 Exam Year: {p.year}</span>
                <span className="pyq-meta-item">📋 {p.totalMarks || 350} Marks</span>
                <span className="pyq-meta-item">⏱ {p.timeAllowedHours || p.timeAllowed || 3} Hours</span>
                <span className="pyq-meta-item" style={{ color: '#16a34a', fontWeight: 600 }}>NER Directorate</span>
                <span className="pyq-meta-item" style={{ color: '#94a3b8' }}>⬇ {p.downloadCount || 0} downloads</span>
              </div>
              <div className="pyq-actions">
                {(p.questionPaperUrl || p.paperUrl) && (
                  <>
                    <a
                      href={p.questionPaperUrl || p.paperUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary"
                      style={{ fontSize: '0.8rem', padding: '6px 12px', textDecoration: 'none' }}>
                      📄 View Paper
                    </a>
                    <a
                      href={p.questionPaperUrl || p.paperUrl}
                      download={`${p.year}_${p.examType}_Cert_Question_Paper.pdf`}
                      className="btn-icon"
                      style={{ fontSize: '0.8rem', padding: '6px 12px', textDecoration: 'none' }}>
                      ⬇ Download
                    </a>
                  </>
                )}
                {p.answerKeyUrl && (
                  <a
                    href={p.answerKeyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                    style={{ fontSize: '0.8rem', padding: '6px 12px', textDecoration: 'none', color: '#16a34a', borderColor: '#bbf7d0' }}>
                    🔑 Answer Key
                  </a>
                )}
                <button
                  className="btn-danger"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => handleDelete(p._id, p.title)}>
                  🗑
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Direct PDF Upload PYQ Modal ── */}
      {showUpload && (
        <Modal title="⬆ Upload Official PYQ Paper" onClose={() => setShowUpload(false)}>
          <form onSubmit={handleUpload}>

            {/* 1. Target Certificate Switcher */}
            <div style={{ marginBottom: 18 }}>
              <label className="form-label" style={{ marginBottom: 8 }}>Target Certificate Exam *</label>
              <div className="upload-mode-toggle">
                <button
                  type="button"
                  className={`upload-mode-btn${form.examType === 'B' ? ' active' : ''}`}
                  onClick={() => {
                    setForm(prev => ({
                      ...prev,
                      examType: 'B',
                      title: generatePYQTitle('B', prev.year),
                    }));
                  }}>
                  🎖️ B-Certificate
                </button>
                <button
                  type="button"
                  className={`upload-mode-btn${form.examType === 'C' ? ' active' : ''}`}
                  onClick={() => {
                    setForm(prev => ({
                      ...prev,
                      examType: 'C',
                      title: generatePYQTitle('C', prev.year),
                    }));
                  }}>
                  🎖️ C-Certificate
                </button>
              </div>
            </div>

            <div className="form-grid">
              {/* Examination Year */}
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
                      title: generatePYQTitle(prev.examType, yr),
                    }));
                  }}>
                  {Array.from({ length: 12 }, (_, i) => CURRENT_PYQ_YEAR - i).map(yr => (
                    <option key={yr} value={yr}>{yr} Annual Examination</option>
                  ))}
                </select>
              </div>

              {/* DG NCC Standard Scheme Info */}
              <div className="form-group">
                <label className="form-label">Exam Standard Format</label>
                <div style={{
                  background: '#f8fafc',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '9px 12px',
                  fontSize: '0.82rem',
                  color: 'var(--navy, #1a237e)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '42px',
                }}>
                  <span>📋 350 Marks • 3 Hours • NER Directorate</span>
                </div>
              </div>

              {/* Paper Title (Auto-suggested) */}
              <div className="form-group full-width">
                <label className="form-label">Paper Title *</label>
                <input
                  className="form-input"
                  required
                  value={form.title}
                  onChange={e => setF('title', e.target.value)}
                  placeholder="e.g. 2024 B-Certificate Official Question Paper"
                />
              </div>
            </div>

            {/* 2. Attachment Mode Toggle */}
            <div style={{ marginTop: 18, borderTop: '1px solid #e2e8f0', paddingTop: 16 }}>
              <label className="form-label" style={{ marginBottom: 8 }}>Attachment Source *</label>
              <div className="upload-mode-toggle" style={{ marginBottom: 14 }}>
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
                  🔗 Or Provide External Link
                </button>
              </div>

              {uploadMode === 'file' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Primary: Question Paper PDF */}
                  <div>
                    <label className="form-label" style={{ fontSize: '0.84rem' }}>
                      1. Official Question Paper PDF *
                    </label>
                    {selectedPaperFile ? (
                      <div className="file-selected-box">
                        <div className="file-selected-left">
                          <span className="file-selected-icon">📄</span>
                          <div>
                            <div className="file-selected-name">{selectedPaperFile.name}</div>
                            <div className="file-selected-size">
                              Size: {formatBytes(selectedPaperFile.size)} • Ready to publish
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn-remove-file"
                          onClick={() => setSelectedPaperFile(null)}>
                          ✕ Change File
                        </button>
                      </div>
                    ) : (
                      <label className="file-dropzone">
                        <input
                          type="file"
                          accept=".pdf"
                          style={{ display: 'none' }}
                          onChange={handlePaperFileChange}
                        />
                        <span className="file-dropzone-icon">📤</span>
                        <div className="file-dropzone-text">Click here to browse Question Paper PDF from your computer</div>
                        <div className="file-dropzone-sub">Supported format: PDF up to 25 MB</div>
                      </label>
                    )}
                  </div>

                  {/* Optional: Answer Key PDF */}
                  <div>
                    <label className="form-label" style={{ fontSize: '0.84rem' }}>
                      2. Answer Key / Scoring Guide PDF <span style={{ color: '#64748b', fontWeight: 'normal' }}>(Optional)</span>
                    </label>
                    {selectedKeyFile ? (
                      <div className="file-selected-box">
                        <div className="file-selected-left">
                          <span className="file-selected-icon">🔑</span>
                          <div>
                            <div className="file-selected-name">{selectedKeyFile.name}</div>
                            <div className="file-selected-size">
                              Size: {formatBytes(selectedKeyFile.size)} • Ready to attach
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn-remove-file"
                          onClick={() => setSelectedKeyFile(null)}>
                          ✕ Remove
                        </button>
                      </div>
                    ) : (
                      <label className="file-dropzone" style={{ padding: '12px 16px', background: '#f8fafc' }}>
                        <input
                          type="file"
                          accept=".pdf"
                          style={{ display: 'none' }}
                          onChange={handleKeyFileChange}
                        />
                        <span className="file-dropzone-icon" style={{ fontSize: '1.2rem' }}>🔑</span>
                        <div className="file-dropzone-text" style={{ fontSize: '0.82rem' }}>
                          Optional: Click to attach Official Answer Key / Solution PDF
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
                      placeholder="https://drive.google.com/file/... or https://..."
                    />
                  </div>
                  <div className="form-group full-width">
                    <label className="form-label">Answer Key URL (Optional)</label>
                    <input
                      className="form-input"
                      type="url"
                      value={form.answerKeyUrl}
                      onChange={e => setF('answerKeyUrl', e.target.value)}
                      placeholder="https://... (optional)"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer" style={{ marginTop: 22 }}>
              <button type="button" className="btn-secondary" onClick={() => setShowUpload(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? <><Spinner sm /> Uploading Paper…</> : '⬆ Publish Question Paper'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  MAIN DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════
const TABS = [
  { id: 'resources', label: '📚 Syllabus & Resources' },
  { id: 'questions', label: '🎯 Question Bank' },
  { id: 'tests', label: '⏱ Tests Manager' },
  { id: 'pyq', label: '🎖 PYQ Hub' },
];

export default function LearningAdminDashboardView() {
  const [activeTab, setActiveTab] = useState('resources');
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Load overview KPIs
  useEffect(() => {
    (async () => {
      setOverviewLoading(true);
      try {
        const data = await learningApi.getOverview();
        setOverview(data);
      } catch {
        // non-critical, ignore
      } finally {
        setOverviewLoading(false);
      }
    })();
  }, []);

  // Banner helper used by child tabs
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
      {/* ── Top Section: 50:50 Split Grid (Demography Card & 4 Summary Cards) ── */}
      <div className="learning-top-grid">
        {/* Left Card (50%): Demography Card */}
        <div className="card learning-demography-card">
          <div className="learning-demography-header">
            <h1 className="learning-demography-title">Learning &amp; Training Management</h1>
            <p className="learning-demography-subtext">
              Comprehensive institutional training syllabus, verified DG NCC Common &amp; Specialised subjects, question bank repository, computer-based mock assessments, and historical PYQ archives across 3 Assam Bn SD &amp; 62 Assam Bn SW.
            </p>
          </div>
        </div>

        {/* Right Card (50%): Summary Metric Deck */}
        <div className="card learning-summary-deck-card">
          <div className="learning-summary-grid">
            <div className="learning-stat-card">
              <span className="stat-icon">📚</span>
              <span className="stat-label">Total Resources</span>
              <span className="stat-value">
                {overviewLoading ? <Spinner sm /> : (overview?.totalResources ?? '—')}
              </span>
            </div>
            <div className="learning-stat-card gold-accent">
              <span className="stat-icon">🎯</span>
              <span className="stat-label">Total Questions</span>
              <span className="stat-value">
                {overviewLoading ? <Spinner sm /> : (overview?.totalQuestions ?? '—')}
              </span>
            </div>
            <div className="learning-stat-card">
              <span className="stat-icon">⏱</span>
              <span className="stat-label">Active Tests</span>
              <span className="stat-value">
                {overviewLoading ? <Spinner sm /> : (overview?.activeTests ?? '—')}
              </span>
            </div>
            <div className="learning-stat-card gold-accent">
              <span className="stat-icon">🎖</span>
              <span className="stat-label">Total PYQs</span>
              <span className="stat-value">
                {overviewLoading ? <Spinner sm /> : (overview?.totalPYQs ?? '—')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Banners ─────────────────────────────────────────────── */}
      {errorMsg && <div className="error-banner">⚠ {errorMsg}</div>}
      {successMsg && <div className="action-banner">✓ {successMsg}</div>}

      {/* ── Tab Bar ─────────────────────────────────────────────── */}
      <div className="learning-main-tabs">
        {TABS.map(tab => (
          <button key={tab.id}
            className={`learning-main-tab-btn${activeTab === tab.id ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab Content ─────────────────────────────────────────── */}
      {activeTab === 'resources' && <ResourcesTab onBanner={handleBanner} />}
      {activeTab === 'questions' && <QuestionBankTab onBanner={handleBanner} />}
      {activeTab === 'tests' && <TestsTab onBanner={handleBanner} />}
      {activeTab === 'pyq' && <PYQHubTab onBanner={handleBanner} />}
    </div>
  );
}
