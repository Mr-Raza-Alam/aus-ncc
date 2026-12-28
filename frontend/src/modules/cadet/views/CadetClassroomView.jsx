import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import CadetAttendanceView from '../../attendance/views/CadetAttendanceView';
import learningApi from '../../learning/services/learningApi';
import Loader from '../../../components/Loader/Loader';
import Pagination from '../../../components/Pagination/Pagination';
import { normalizeSubjectCode, resolveTestScope } from '../../learning/utils/testDisplay';
import './CadetClassroomView.css';

const PAGE_SIZE = 10;

function formatYearLabel(yr) {
  const n = Number(yr) || 1;
  if (n === 1) return '1st Year';
  if (n === 2) return '2nd Year';
  if (n === 3) return '3rd Year';
  return `Year ${n}`;
}

function isSyllabusForCadetYear(resourceYear, cadetYear) {
  const raw = String(resourceYear || 'all').trim().toLowerCase();
  if (!raw || raw === 'all' || raw.includes('all')) return true;
  const yr = String(Number(cadetYear) || 1);
  if (raw === yr) return true;
  if (yr === '1' && raw.includes('1st')) return true;
  if (yr === '2' && raw.includes('2nd')) return true;
  if (yr === '3' && raw.includes('3rd')) return true;
  return false;
}

function getCleanNoteTitle(topic = {}) {
  const t = String(topic.title || '').trim();
  if (t) return t;
  const f = String(topic.fileName || '').trim();
  if (f) return f.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  return 'Study Note';
}

async function downloadPdfFile(url, filename) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `${(filename || 'ncc-note').replace(/[^a-z0-9-_ ]/gi, '_')}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export default function CadetClassroomView() {
  const { user } = useAuth();
  const cadetYear = Number(user?.year) || 1;
  const yearLabel = formatYearLabel(cadetYear);

  const [subTab, setSubTab] = useState('attendance'); // 'attendance' | 'notes' | 'pyqs'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Study Notes state
  const [subjects, setSubjects] = useState([]);
  const [resources, setResources] = useState([]);
  const [mocks, setMocks] = useState([]);
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [selectedSubjectCode, setSelectedSubjectCode] = useState('ALL');
  const [subjectPage, setSubjectPage] = useState(1);
  const [showSyllabusModal, setShowSyllabusModal] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState('');

  // PYQs state
  const [pyqs, setPyqs] = useState([]);
  const [pyqsLoaded, setPyqsLoaded] = useState(false);
  const [certFilter, setCertFilter] = useState('ALL'); // 'ALL' | 'B' | 'C'

  const loadStudyNotes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [subRes, resRes, testsRes] = await Promise.all([
        learningApi.getCadetSyllabusSubjects(),
        learningApi.getCadetResources().catch(() => ({ data: [] })),
        learningApi.getCadetTests().catch(() => ({ data: { mocks: [] } })),
      ]);
      const list = Array.isArray(subRes?.data) ? subRes.data : [];
      const resList = Array.isArray(resRes?.data)
        ? resRes.data
        : Array.isArray(resRes)
        ? resRes
        : [];
      const mockList = Array.isArray(testsRes?.data?.mocks) ? testsRes.data.mocks : [];
      setSubjects(list);
      setResources(resList);
      setMocks(mockList);
      setNotesLoaded(true);
    } catch (err) {
      setError(err.message || 'Failed to load study notes.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPyqs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await learningApi.getCadetPYQs();
      setPyqs(Array.isArray(res?.data) ? res.data : []);
      setPyqsLoaded(true);
    } catch (err) {
      setError(err.message || 'Failed to load PYQ papers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'notes' && !notesLoaded) {
      loadStudyNotes();
    } else if (subTab === 'pyqs' && !pyqsLoaded) {
      loadPyqs();
    }
  }, [subTab, notesLoaded, pyqsLoaded, loadStudyNotes, loadPyqs]);

  // Count strictly single-subject mocks per canonical subject code (no clusters, no Full Syllabus)
  const singleMockCountByCode = useMemo(() => {
    const counts = new Map();
    mocks.forEach((m) => {
      const scope = resolveTestScope(m);
      if (scope.mode !== 'single' || scope.codes.length !== 1) return;
      const code = scope.codes[0];
      counts.set(code, (counts.get(code) || 0) + 1);
    });
    return counts;
  }, [mocks]);

  // All uploaded notes across all 19 subjects are visible to every cadet (no year filter)
  const subjectsWithNotes = useMemo(
    () =>
      subjects.map((s) => {
        const uploadedTopics = (s.topics || []).filter((t) => Boolean(t.fileUrl || t.r2Key));
        const canonCode = normalizeSubjectCode(s.subjectCode || s.subjectName);
        return {
          ...s,
          uploadedTopics,
          singleMockCount: singleMockCountByCode.get(canonCode) || 0,
        };
      }),
    [subjects, singleMockCountByCode]
  );

  const commonSubjects = useMemo(
    () => subjectsWithNotes.filter((s) => s.category === 'Common'),
    [subjectsWithNotes]
  );

  const specialisedSubjects = useMemo(
    () => subjectsWithNotes.filter((s) => s.category !== 'Common'),
    [subjectsWithNotes]
  );

  const pagedSubjects = useMemo(() => {
    const start = (subjectPage - 1) * PAGE_SIZE;
    return subjectsWithNotes.slice(start, start + PAGE_SIZE);
  }, [subjectsWithNotes, subjectPage]);

  const activeSubject = useMemo(() => {
    if (selectedSubjectCode === 'ALL') return null;
    return subjectsWithNotes.find((s) => s.subjectCode === selectedSubjectCode) || null;
  }, [subjectsWithNotes, selectedSubjectCode]);

  // Year-matching Official Master Syllabus PDFs for the Syllabus button
  const myYearSyllabus = useMemo(
    () =>
      resources.filter(
        (r) =>
          Boolean(r?.fileUrl) &&
          (r.isMasterSyllabus || r.resourceType === 'syllabus') &&
          isSyllabusForCadetYear(r.targetYear, cadetYear)
      ),
    [resources, cadetYear]
  );

  const filteredPyqs = useMemo(() => {
    if (certFilter === 'ALL') return pyqs;
    return pyqs.filter((p) => {
      const cert = String(p.examType || p.certType || p.certificate || p.targetCert || '').toUpperCase();
      return cert.includes(certFilter);
    });
  }, [pyqs, certFilter]);

  const handleDownload = async (key, url, title, pyqId = null) => {
    setDownloadingKey(key);
    try {
      if (pyqId) {
        learningApi.recordPYQDownload(pyqId).catch(() => {});
      }
      await downloadPdfFile(url, title);
    } finally {
      setDownloadingKey('');
    }
  };

  return (
    <div className="ccls-wrap">
      <div className="ccls-tabs">
        <button
          type="button"
          className={`ccls-tab ${subTab === 'attendance' ? 'active' : ''}`}
          onClick={() => setSubTab('attendance')}
        >
          Attendance
        </button>
        <button
          type="button"
          className={`ccls-tab ${subTab === 'notes' ? 'active' : ''}`}
          onClick={() => setSubTab('notes')}
        >
          Study Notes
        </button>
        <button
          type="button"
          className={`ccls-tab ${subTab === 'pyqs' ? 'active' : ''}`}
          onClick={() => setSubTab('pyqs')}
        >
          PYQ Papers
        </button>
      </div>

      {/* 1. Attendance & History */}
      {subTab === 'attendance' && <CadetAttendanceView />}

      {/* 2. Study Notes (Clean Subject Summary -> Drill into Notes + Syllabus Button) */}
      {subTab === 'notes' && (
        <>
          <div className="ccls-toolbar">
            <div className="ccls-select-group">
              <label htmlFor="cadet-subject-select" className="ccls-select-label">
                Subject
              </label>
              <select
                id="cadet-subject-select"
                className="ccls-subject-select"
                value={selectedSubjectCode}
                onChange={(e) => setSelectedSubjectCode(e.target.value)}
              >
                <option value="ALL">All Subjects</option>
                <optgroup label="Common Subjects">
                  {commonSubjects.map((s) => (
                    <option key={s.subjectCode} value={s.subjectCode}>
                      {s.subjectName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Specialised Subjects">
                  {specialisedSubjects.map((s) => (
                    <option key={s.subjectCode} value={s.subjectCode}>
                      {s.subjectName}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <button
              type="button"
              className="ccls-syllabus-btn"
              onClick={() => setShowSyllabusModal(true)}
            >
              Syllabus
            </button>
          </div>

          {error && <div className="ccls-error">{error}</div>}
          {loading ? (
            <Loader text="Loading Study Notes…" />
          ) : selectedSubjectCode === 'ALL' ? (
            <>
              <div className="ccls-table-wrap">
                <table className="ccls-table">
                  <thead>
                    <tr>
                      <th style={{ width: '64px' }}>S No.</th>
                      <th>Subject</th>
                      <th style={{ width: '100px', textAlign: 'center' }}>Notes</th>
                      <th style={{ width: '100px', textAlign: 'center' }}>Mocks</th>
                      <th style={{ width: '120px', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjectsWithNotes.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="ccls-empty-cell">
                          No subjects available yet.
                        </td>
                      </tr>
                    ) : (
                      pagedSubjects.map((s, idx) => {
                        const count = s.uploadedTopics.length;
                        const serial = (subjectPage - 1) * PAGE_SIZE + idx + 1;
                        return (
                          <tr key={s.subjectCode}>
                            <td className="ccls-sno-cell">{serial}</td>
                            <td className="ccls-topic-cell">{s.subjectName}</td>
                            <td style={{ textAlign: 'center', fontWeight: 600 }}>{count}</td>
                            <td style={{ textAlign: 'center', fontWeight: 600 }}>{s.singleMockCount}</td>
                            <td style={{ textAlign: 'right' }}>
                              {count > 0 ? (
                                <button
                                  type="button"
                                  className="ccls-view-btn"
                                  onClick={() => setSelectedSubjectCode(s.subjectCode)}
                                >
                                  View
                                </button>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={subjectPage}
                totalItems={subjectsWithNotes.length}
                pageSize={PAGE_SIZE}
                onPageChange={setSubjectPage}
                itemLabel="subjects"
              />
            </>
          ) : (
            <>
              <div className="ccls-drill-header">
                <button
                  type="button"
                  className="ccls-back-link"
                  onClick={() => setSelectedSubjectCode('ALL')}
                >
                  ← All Subjects
                </button>
                {activeSubject && (
                  <span className="ccls-drill-title">
                    {activeSubject.subjectName} ({activeSubject.uploadedTopics.length}{' '}
                    {activeSubject.uploadedTopics.length === 1 ? 'Note' : 'Notes'})
                  </span>
                )}
              </div>

              <div className="ccls-table-wrap">
                <table className="ccls-table">
                  <thead>
                    <tr>
                      <th>Note</th>
                      <th style={{ width: '110px' }}>Size</th>
                      <th style={{ textAlign: 'right', width: '110px' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!activeSubject || activeSubject.uploadedTopics.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="ccls-empty-cell">
                          No notes uploaded for this subject yet.
                        </td>
                      </tr>
                    ) : (
                      activeSubject.uploadedTopics.map((t) => {
                        const key = t.topicCode || t.title || t.fileName;
                        const url = t.fileUrl || '';
                        const noteTitle = getCleanNoteTitle(t);
                        return (
                          <tr key={key}>
                            <td className="ccls-topic-cell">{noteTitle}</td>
                            <td>{t.fileSizeKB ? `${Math.round(t.fileSizeKB)} KB` : '—'}</td>
                            <td>
                              <div className="ccls-icon-actions">
                                {url ? (
                                  <>
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="ccls-icon-btn"
                                      title="View PDF"
                                      aria-label={`View ${noteTitle}`}
                                    >
                                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
                                        <circle cx="12" cy="12" r="3" />
                                      </svg>
                                    </a>
                                    <button
                                      type="button"
                                      className="ccls-icon-btn"
                                      title="Download PDF"
                                      aria-label={`Download ${noteTitle}`}
                                      disabled={downloadingKey === key}
                                      onClick={() => handleDownload(key, url, noteTitle)}
                                    >
                                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="10" />
                                        <path d="M12 8v8" />
                                        <path d="m8.5 12.5 3.5 3.5 3.5-3.5" />
                                      </svg>
                                    </button>
                                  </>
                                ) : (
                                  <span style={{ color: '#94a3b8' }}>—</span>
                                )}
                              </div>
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
        </>
      )}

      {/* 3. PYQ Papers */}
      {subTab === 'pyqs' && (
        <>
          <div className="ccls-toolbar">
            <div className="ccls-pills">
              {[
                { key: 'ALL', label: 'All Papers' },
                { key: 'B', label: 'B-Cert' },
                { key: 'C', label: 'C-Cert' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`ccls-pill ${certFilter === item.key ? 'active' : ''}`}
                  onClick={() => setCertFilter(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="ccls-error">{error}</div>}
          {loading ? (
            <Loader text="Loading PYQ Papers…" />
          ) : (
            <div className="ccls-table-wrap">
              <table className="ccls-table">
                <thead>
                  <tr>
                    <th>Paper Title</th>
                    <th>Certificate</th>
                    <th>Year</th>
                    <th style={{ textAlign: 'right', width: '110px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPyqs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="ccls-empty-cell">
                        No previous year question papers uploaded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredPyqs.map((p) => {
                      const rawCert = String(p.examType || p.certType || p.certificate || p.targetCert || '').toUpperCase();
                      const certLabel = rawCert === 'B' ? 'B-Cert' : rawCert === 'C' ? 'C-Cert' : rawCert || 'B/C';
                      const paperUrl = p.questionPaperUrl || p.fileUrl || p.url || '';
                      const keyUrl = p.answerKeyUrl || '';
                      return (
                        <tr key={p._id}>
                          <td className="ccls-topic-cell">
                            <div>{p.title}</div>
                            {keyUrl && (
                              <a
                                href={keyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: '0.76rem', fontWeight: 600, color: '#1d4ed8', textDecoration: 'none' }}
                              >
                                View Answer Key →
                              </a>
                            )}
                          </td>
                          <td>
                            <span className="ccls-cert-badge">{certLabel}</span>
                          </td>
                          <td>{p.year || p.examYear || '—'}</td>
                          <td>
                            <div className="ccls-icon-actions">
                              {paperUrl ? (
                                <>
                                  <a
                                    href={paperUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="ccls-icon-btn"
                                    title="View PDF"
                                    aria-label={`View ${p.title}`}
                                  >
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
                                      <circle cx="12" cy="12" r="3" />
                                    </svg>
                                  </a>
                                  <button
                                    type="button"
                                    className="ccls-icon-btn"
                                    title="Download PDF"
                                    aria-label={`Download ${p.title}`}
                                    disabled={downloadingKey === p._id}
                                    onClick={() => handleDownload(p._id, paperUrl, p.title, p._id)}
                                  >
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                      <circle cx="12" cy="12" r="10" />
                                      <path d="M12 8v8" />
                                      <path d="m8.5 12.5 3.5 3.5 3.5-3.5" />
                                    </svg>
                                  </button>
                                </>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Year-Wise Syllabus Modal */}
      {showSyllabusModal && (
        <div className="ccls-modal-backdrop" onClick={() => setShowSyllabusModal(false)}>
          <div className="ccls-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="ccls-modal-head">
              <h3>{yearLabel} Syllabus</h3>
              <button
                type="button"
                className="ccls-modal-close"
                aria-label="Close"
                onClick={() => setShowSyllabusModal(false)}
              >
                ×
              </button>
            </div>
            <div className="ccls-modal-body">
              {myYearSyllabus.length === 0 ? (
                <p className="ccls-syllabus-empty">
                  Your <strong>{yearLabel}</strong> syllabus has not been uploaded yet. Please request
                  your SUO or CTO to upload it.
                </p>
              ) : (
                <div className="ccls-syllabus-list">
                  {myYearSyllabus.map((item) => {
                    const sizeKB = item.fileSize ? Math.round(item.fileSize / 1024) : 0;
                    const key = `syl-${item._id}`;
                    return (
                      <div key={item._id} className="ccls-syllabus-row">
                        <div className="ccls-syllabus-meta">
                          <div className="ccls-syllabus-name">{item.title}</div>
                          {sizeKB > 0 && <div className="ccls-syllabus-size">{sizeKB} KB</div>}
                        </div>
                        <div className="ccls-icon-actions" style={{ width: 'auto' }}>
                          <a
                            href={item.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ccls-icon-btn"
                            title="View PDF"
                            aria-label={`View ${item.title}`}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </a>
                          <button
                            type="button"
                            className="ccls-icon-btn"
                            title="Download PDF"
                            aria-label={`Download ${item.title}`}
                            disabled={downloadingKey === key}
                            onClick={() => handleDownload(key, item.fileUrl, item.title)}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="12" cy="12" r="10" />
                              <path d="M12 8v8" />
                              <path d="m8.5 12.5 3.5 3.5 3.5-3.5" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="ccls-modal-foot">
              <button
                type="button"
                className="ccls-view-btn"
                onClick={() => setShowSyllabusModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
