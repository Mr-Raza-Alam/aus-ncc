import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import CadetAttendanceView from '../../attendance/views/CadetAttendanceView';
import learningApi from '../../learning/services/learningApi';
import Loader from '../../../components/Loader/Loader';
import './CadetClassroomView.css';

function isTopicAllowedForYear(topicYear, cadetYear) {
  const ty = String(topicYear || 'All Years').toLowerCase();
  if (ty.includes('all')) return true;
  const yr = Number(cadetYear) || 1;
  if (ty.includes('1st') || ty === '1') return yr >= 1;
  if (ty.includes('2nd') || ty === '2') return yr >= 2;
  if (ty.includes('3rd') || ty === '3') return yr >= 3;
  return true;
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

  const [subTab, setSubTab] = useState('attendance'); // 'attendance' | 'notes' | 'pyqs'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Study Notes state
  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectCode, setSelectedSubjectCode] = useState('');
  const [downloadingKey, setDownloadingKey] = useState('');

  // PYQs state
  const [pyqs, setPyqs] = useState([]);
  const [certFilter, setCertFilter] = useState('ALL'); // 'ALL' | 'B' | 'C'

  const loadStudyNotes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await learningApi.getCadetSyllabusSubjects();
      const list = res?.data || [];
      setSubjects(list);
      if (list.length > 0) {
        setSelectedSubjectCode((prev) => prev || list[0].subjectCode);
      }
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
      setPyqs(res?.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load PYQ papers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'notes' && subjects.length === 0) {
      loadStudyNotes();
    } else if (subTab === 'pyqs' && pyqs.length === 0) {
      loadPyqs();
    }
  }, [subTab, subjects.length, pyqs.length, loadStudyNotes, loadPyqs]);

  const subjectsWithNotes = useMemo(
    () =>
      subjects.map((s) => {
        const uploadedTopics = (s.topics || []).filter(
          (t) => Boolean(t.fileUrl || t.r2Key) && isTopicAllowedForYear(t.targetYear, cadetYear)
        );
        return { ...s, uploadedTopics };
      }),
    [subjects, cadetYear]
  );

  const commonSubjects = useMemo(
    () => subjectsWithNotes.filter((s) => s.category === 'Common'),
    [subjectsWithNotes]
  );

  const specialisedSubjects = useMemo(
    () => subjectsWithNotes.filter((s) => s.category !== 'Common'),
    [subjectsWithNotes]
  );

  const activeSubject = useMemo(
    () => subjectsWithNotes.find((s) => s.subjectCode === selectedSubjectCode) || null,
    [subjectsWithNotes, selectedSubjectCode]
  );

  const filteredPyqs = useMemo(() => {
    if (certFilter === 'ALL') return pyqs;
    return pyqs.filter((p) => {
      const cert = String(p.certType || p.certificate || p.targetCert || '').toUpperCase();
      return cert.includes(certFilter);
    });
  }, [pyqs, certFilter]);

  const handleDownload = async (key, url, title) => {
    setDownloadingKey(key);
    try {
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

      {/* 2. Study Notes (Subject Dropdown + View & Download Icons) */}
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
                <optgroup label="Common Subjects">
                  {commonSubjects.map((s) => (
                    <option key={s.subjectCode} value={s.subjectCode}>
                      {s.subjectName} ({s.uploadedTopics.length} {s.uploadedTopics.length === 1 ? 'PDF' : 'PDFs'})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Specialised Subjects">
                  {specialisedSubjects.map((s) => (
                    <option key={s.subjectCode} value={s.subjectCode}>
                      {s.subjectName} ({s.uploadedTopics.length} {s.uploadedTopics.length === 1 ? 'PDF' : 'PDFs'})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          {error && <div className="ccls-error">{error}</div>}
          {loading ? (
            <Loader text="Loading Study Notes…" />
          ) : (
            <div className="ccls-table-wrap">
              <table className="ccls-table">
                <thead>
                  <tr>
                    <th>Topic Title</th>
                    <th>Year</th>
                    <th>Size</th>
                    <th style={{ textAlign: 'right', width: '110px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {!activeSubject || activeSubject.uploadedTopics.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="ccls-empty-cell">
                        No notes uploaded for this subject yet.
                      </td>
                    </tr>
                  ) : (
                    activeSubject.uploadedTopics.map((t) => {
                      const key = t.topicCode || t.title;
                      const url = t.fileUrl || '';
                      return (
                        <tr key={key}>
                          <td className="ccls-topic-cell">{t.title}</td>
                          <td>{t.targetYear || 'All Years'}</td>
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
                                    aria-label={`View ${t.title}`}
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
                                    aria-label={`Download ${t.title}`}
                                    disabled={downloadingKey === key}
                                    onClick={() => handleDownload(key, url, t.title)}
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
                      const cert = p.certType || p.certificate || p.targetCert || 'B/C';
                      const url = p.fileUrl || p.url || '';
                      return (
                        <tr key={p._id}>
                          <td className="ccls-topic-cell">{p.title}</td>
                          <td>
                            <span className="ccls-cert-badge">{cert}</span>
                          </td>
                          <td>{p.year || p.examYear || '—'}</td>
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
                                    onClick={() => handleDownload(p._id, url, p.title)}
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
    </div>
  );
}
