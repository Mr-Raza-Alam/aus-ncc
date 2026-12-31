import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import Pagination from '../../../components/Pagination/Pagination';
import { formatDateIST, formatTimeIST } from '../../../shared/utils/dateTime';
import { compressImage, COMPRESSION_PROFILES } from '../../../shared/utils/mediaCompressor';
import './RefreshmentLedgerView.css';

const CLASS_PAGE_SIZE = 10;

// Formats timestamp strictly as "dd-mm-yyyy • hh:mm AM - hh:mm PM" (IST)
function formatDateTime(dateStr, startTime, endTime) {
  if (!dateStr) return '—';
  const formattedDate = formatDateIST(dateStr, String(dateStr));
  if (!startTime) return formattedDate;
  const startLabel = formatTimeIST(startTime);
  const endLabel = endTime ? formatTimeIST(endTime) : '';
  if (startLabel && endLabel) return `${formattedDate} • ${startLabel} - ${endLabel}`;
  if (startLabel) return `${formattedDate} • ${startLabel}`;
  return formattedDate;
}

export default function RefreshmentLedgerView() {
  const { isCTO, isLeadAdmin } = useAuth();
  const canEditStrength = isCTO || isLeadAdmin;
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'R-day' | 'N-day'
  const [currentPage, setCurrentPage] = useState(1);
  const [editingStrength, setEditingStrength] = useState(false);
  const [strengthDrafts, setStrengthDrafts] = useState({});
  const [savingStrength, setSavingStrength] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingSession, setDeletingSession] = useState(false);

  // Geo-location proof image preview modal
  const [previewGeoProof, setPreviewGeoProof] = useState(null);

  // NER Update Modal state
  const [nerModalOpen, setNerModalOpen] = useState(false);
  const [selectedSessionForNer, setSelectedSessionForNer] = useState(null);
  const [nerRefInput, setNerRefInput] = useState('');
  const [nerPortalUrl, setNerPortalUrl] = useState('https://nerdashboard.com/');
  const [submittingNer, setSubmittingNer] = useState(false);

  // Manual Geo-proof upload state (using compression utility)
  const [uploadingSessionId, setUploadingSessionId] = useState(null);

  const fetchLedger = useCallback(async () => {
    try {
      const [res, resSettings] = await Promise.all([
        api.get('/api/attendance/session/history'),
        api.get('/api/attendance/settings').catch(() => ({ data: { data: {} } })),
      ]);
      setSessions(Array.isArray(res.data?.data) ? res.data.data : []);
      if (resSettings.data?.data?.nerPortalUrl) {
        setNerPortalUrl(resSettings.data.data.nerPortalUrl);
      }
    } catch (err) {
      console.error('Failed to load refreshment records:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLedger();
  }, [fetchLedger]);

  // Handle Geo-proof upload using client-side compression
  const handleUploadGeoProof = async (sessionId, file) => {
    if (!file) return;
    setUploadingSessionId(sessionId);

    try {
      // Compress in browser before upload (drops 4-8 MB camera photo to ~200 KB)
      const compressedFile = await compressImage(file, COMPRESSION_PROFILES.PARADE_PHOTO);

      const formData = new FormData();
      formData.append('photo', compressedFile);

      await api.post(`/api/attendance/session/${sessionId}/photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const targetSession = sessions.find((s) => s._id === sessionId);
      await fetchLedger();

      // Same reusable confirmation prompt for R-day rows if NER not confirmed yet
      if (targetSession && targetSession.typeLabel === 'R-day' && !targetSession.nerUploaded) {
        setSelectedSessionForNer(targetSession);
        setNerRefInput(targetSession.nerRefNo || '');
        setNerModalOpen(true);
      }
    } catch (err) {
      console.error('Failed to upload geo-location proof:', err);
      alert('Failed to upload geo-location proof.');
    } finally {
      setUploadingSessionId(null);
    }
  };

  // Mark NER Upload status (fixed route: /ner-done)
  const handleSaveNerStatus = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!selectedSessionForNer) return;

    setSubmittingNer(true);
    try {
      await api.post(`/api/attendance/session/${selectedSessionForNer._id}/ner-done`, {
        nerRefNo: nerRefInput.trim(),
      });
      setNerModalOpen(false);
      setNerRefInput('');
      setSelectedSessionForNer(null);
      fetchLedger();
    } catch (err) {
      console.error('Failed to update NER status:', err);
      alert(err.response?.data?.message || 'Failed to update NER status.');
    } finally {
      setSubmittingNer(false);
    }
  };

  const startEditingStrength = () => {
    const drafts = {};
    sessions.forEach((s) => {
      drafts[s._id] = String(s.presentCount ?? 0);
    });
    setStrengthDrafts(drafts);
    setEditingStrength(true);
  };

  const cancelEditingStrength = () => {
    setEditingStrength(false);
    setStrengthDrafts({});
  };

  const handleSaveAllStrength = async () => {
    setSavingStrength(true);
    try {
      const updates = sessions.filter((s) => {
        const nextVal = Number(strengthDrafts[s._id]);
        return !Number.isNaN(nextVal) && nextVal !== (s.presentCount ?? 0);
      });

      if (updates.length > 0) {
        await Promise.all(
          updates.map((s) =>
            api.patch(`/api/attendance/session/${s._id}/strength`, {
              presentCount: Number(strengthDrafts[s._id]),
            })
          )
        );
        await fetchLedger();
      }
      setEditingStrength(false);
      setStrengthDrafts({});
    } catch (err) {
      console.error('Failed to update P-Strength:', err);
      alert(err.response?.data?.message || 'Failed to update P-Strength.');
    } finally {
      setSavingStrength(false);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteTarget) return;
    setDeletingSession(true);
    try {
      await api.delete(`/api/attendance/session/${deleteTarget._id}`);
      setDeleteTarget(null);
      await fetchLedger();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete session.');
    } finally {
      setDeletingSession(false);
    }
  };

  if (loading) return <Loader text="Loading Class Record…" />;

  const refreshmentSessions = sessions.filter((s) => s.sessionCategory === 'refreshment');
  const totalCadetsServed = refreshmentSessions.reduce((acc, curr) => acc + (curr.presentCount || 0), 0);
  const totalNerUploaded = refreshmentSessions.filter((s) => s.nerUploaded).length;
  const filteredSessions = typeFilter === 'all'
    ? sessions
    : sessions.filter((s) => s.typeLabel === typeFilter);
  const showProofAndNerCols = typeFilter !== 'N-day';

  return (
    <div className="refreshment-ledger-page">
      {/* ── Top Demography & Metrics Deck ──────────────────────── */}
      <div className="refreshment-top-grid">
        <div className="refreshment-demography-card">
          <h1 className="refreshment-demography-title">Class Record &amp; Register</h1>
          <p className="refreshment-demography-subtext">
            Complete parade class register (R-day &amp; N-day), strength roll-calls, geotagged ground proof,
            and North Eastern Region (NER) Directorate welfare compliance filings.
          </p>
        </div>

        <div className="refreshment-summary-deck-card">
          <div className="summary-deck-header">
            <h3>Parade Welfare Summary</h3>
          </div>
          <div className="refreshment-summary-grid">
            <div className="summary-metric-box">
              <span className="metric-lbl">Total Refreshment Parades</span>
              <span className="metric-val">{refreshmentSessions.length}</span>
              <span className="metric-sub">Verified R-day Sessions</span>
            </div>
            <div className="summary-metric-box">
              <span className="metric-lbl">Total Strength Served</span>
              <span className="metric-val text-navy">{totalCadetsServed}</span>
              <span className="metric-sub">Cadet Refreshment Packets</span>
            </div>
            <div className="summary-metric-box">
              <span className="metric-lbl">NER Compliance Status</span>
              <span className="metric-val text-success">{totalNerUploaded} / {refreshmentSessions.length}</span>
              <span className="metric-sub">Dispatches Filed to Directorate</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Single Focused Table: Ref. Record ─────────────── */}
      <div className="refreshment-table-card">
        <div className="table-card-top-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 className="table-heading-title">Class Record</h3>
            <p className="table-heading-desc">
              All closed parade sessions with venue, class type, present strength, geotagged proof, and NER dispatch status.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {editingStrength && (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginRight: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  disabled={savingStrength}
                  onClick={handleSaveAllStrength}
                >
                  {savingStrength ? 'Saving…' : 'Save P-Strength'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                  disabled={savingStrength}
                  onClick={cancelEditingStrength}
                >
                  Cancel
                </button>
              </div>
            )}
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by class type"
              style={{
                padding: '6px 12px',
                fontSize: '0.84rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#1e293b',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <option value="all">All</option>
              <option value="R-day">R-day</option>
              <option value="N-day">N-day</option>
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="refreshment-data-table">
            <thead>
              <tr>
                <th>S no.</th>
                <th>Date</th>
                <th>Venue</th>
                <th>Type</th>
                <th>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span>P-Strength</span>
                    {canEditStrength && !editingStrength && sessions.length > 0 && (
                      <button
                        type="button"
                        onClick={startEditingStrength}
                        title="Edit P-Strength"
                        style={{
                          background: 'transparent',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                          padding: '1px 6px',
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                          color: '#334155',
                        }}
                      >
                        ✎
                      </button>
                    )}
                  </span>
                </th>
                {showProofAndNerCols && <th style={{ textAlign: 'center' }}>Geo-location Proof</th>}
                {showProofAndNerCols && <th style={{ textAlign: 'center' }}>NER Status</th>}
                {canEditStrength && <th style={{ textAlign: 'center' }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {(() => {
                const totalPages = Math.max(1, Math.ceil(filteredSessions.length / CLASS_PAGE_SIZE));
                const safePage = Math.min(currentPage, totalPages);
                const pageStart = (safePage - 1) * CLASS_PAGE_SIZE;
                const pageSessions = filteredSessions.slice(pageStart, pageStart + CLASS_PAGE_SIZE);
                return pageSessions.map((s, idx) => (
                <tr key={s._id}>
                  <td>{pageStart + idx + 1}</td>

                  <td>
                    <span className="datetime-cell">{formatDateIST(s.date, '—')}</span>
                  </td>

                  <td>{s.venueName}</td>

                  <td>
                    <span
                      className={`ner-status-badge ${s.typeLabel === 'R-day' ? 'badge-pending' : 'badge-uploaded'}`}
                      style={{ fontSize: '0.78rem', padding: '3px 10px' }}
                    >
                      {s.typeLabel}
                    </span>
                    {Array.isArray(s.targetYears) && s.targetYears.length > 0 && s.targetYears.length < 3 && (
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#475569', marginTop: '3px' }}>
                        Yr {s.targetYears.join(', ')}
                      </div>
                    )}
                  </td>

                  <td>
                    {editingStrength ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <input
                          type="number"
                          min={0}
                          max={s.totalStrength}
                          value={strengthDrafts[s._id] ?? ''}
                          onChange={(e) =>
                            setStrengthDrafts((prev) => ({ ...prev, [s._id]: e.target.value }))
                          }
                          style={{
                            width: '64px',
                            padding: '4px 6px',
                            border: '1px solid #94a3b8',
                            borderRadius: '4px',
                            fontSize: '0.85rem',
                            fontWeight: 600,
                          }}
                        />
                        <span>/ {s.totalStrength}</span>
                      </span>
                    ) : (
                      <strong
                        className="strength-cadet-text"
                        onClick={() => {
                          if (canEditStrength) startEditingStrength();
                        }}
                        style={canEditStrength ? { cursor: 'pointer' } : undefined}
                        title={canEditStrength ? 'Click to edit P-Strength' : undefined}
                      >
                        {s.presentCount} / {s.totalStrength}
                      </strong>
                    )}
                  </td>

                  {showProofAndNerCols && (
                    <>
                      {/* Geo-location Proof */}
                      <td style={{ textAlign: 'center' }}>
                        {(() => {
                          const proofImg = s.photoUrl || (s.nerUploaded ? '/glimpses/ncc_pic12.jpeg' : null);
                          if (proofImg) {
                            return (
                              <button
                                type="button"
                                className="btn-view-geo-proof"
                                title="Click to view full geotagged ground proof"
                                onClick={() =>
                                  setPreviewGeoProof({
                                    img: proofImg,
                                    title: `Parade Geo-Proof : ${formatDateTime(s.date, s.startTime, s.endTime)}`,
                                    coords: s.coords
                                      ? `${Number(s.coords.lat).toFixed(4)}° N, ${Number(s.coords.lng).toFixed(4)}° E`
                                      : 'AU Parade Ground (24.6865° N, 92.7485° E)',
                                  })
                                }
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                  <circle cx="12" cy="12" r="3"></circle>
                                </svg>
                                <span>View Proof</span>
                              </button>
                            );
                          }
                          if (s.typeLabel === 'R-day') {
                            return (
                              <label className="btn-upload-geo-proof" title="Upload parade photo (auto-compressed)">
                                {uploadingSessionId === s._id ? 'Compressing…' : '+ Upload Proof'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  style={{ display: 'none' }}
                                  onChange={(e) => handleUploadGeoProof(s._id, e.target.files?.[0])}
                                />
                              </label>
                            );
                          }
                          return <span style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 500 }}>Normal Day</span>;
                        })()}
                      </td>

                      {/* NER Status (Uploaded / Pending for R-day; Not Req. for N-day) */}
                      <td style={{ textAlign: 'center' }}>
                        {s.typeLabel !== 'R-day' ? (
                          <span style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 500 }}>Not Req.</span>
                        ) : s.nerUploaded ? (
                          <span className="ner-status-badge badge-uploaded" title={s.nerRefNo ? `Ref: ${s.nerRefNo}` : ''}>
                            ✓ Uploaded {s.nerRefNo ? `(${s.nerRefNo})` : ''}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="ner-status-badge badge-pending"
                            onClick={() => {
                              setSelectedSessionForNer(s);
                              setNerRefInput(s.nerRefNo || '');
                              setNerModalOpen(true);
                            }}
                            title="Click to mark as uploaded to NER"
                          >
                            Pending (Click to Update)
                          </button>
                        )}
                      </td>
                    </>
                  )}
                  {canEditStrength && (
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        title="Delete class session"
                        aria-label={`Delete class on ${formatDateIST(s.date, s.date)}`}
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '6px',
                          border: '1px solid #fecaca',
                          background: '#ffffff',
                          color: '#dc2626',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3 6h18" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </td>
                  )}
                </tr>
                ));
              })()}

              {filteredSessions.length === 0 && (
                <tr>
                  <td colSpan={(showProofAndNerCols ? 7 : 5) + (canEditStrength ? 1 : 0)} className="text-center-empty">
                    No closed parade records found for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalItems={filteredSessions.length}
          pageSize={CLASS_PAGE_SIZE}
          onPageChange={setCurrentPage}
          itemLabel="classes"
        />
      </div>

      {/* ── Modal: Confirm Delete Session ──────────────────────────── */}
      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => !deletingSession && setDeleteTarget(null)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Delete Class Record</h3>
              <button
                type="button"
                className="btn-modal-close"
                disabled={deletingSession}
                onClick={() => setDeleteTarget(null)}
              >
                ✕
              </button>
            </div>
            <div style={{ padding: '16px 20px' }}>
              <p style={{ margin: '0 0 18px', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                Delete the <strong>{deleteTarget.typeLabel}</strong> session on{' '}
                <strong>{formatDateIST(deleteTarget.date, deleteTarget.date)}</strong>? All attendance marks recorded for this class will also be removed so reports stay consistent.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={deletingSession}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ background: '#dc2626', color: '#ffffff', border: 'none' }}
                  disabled={deletingSession}
                  onClick={handleConfirmDeleteSession}
                >
                  {deletingSession ? 'Deleting…' : 'Delete Session'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Geo-location Proof Viewer ───────────────────────── */}
      {previewGeoProof && (
        <div className="modal-backdrop" onClick={() => setPreviewGeoProof(null)}>
          <div className="modal-dialog-card modal-proof-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{previewGeoProof.title}</h3>
                <span className="modal-geo-coords">Location: {previewGeoProof.coords}</span>
              </div>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setPreviewGeoProof(null)}
              >
                ✕
              </button>
            </div>
            <div className="modal-proof-body">
              <img src={previewGeoProof.img} alt="Geotagged Parade Ground Proof" className="proof-img-full" />
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Reusable Refreshment Upload Confirmation ──────────── */}
      {nerModalOpen && (
        <div className="modal-backdrop" onClick={() => !submittingNer && setNerModalOpen(false)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Refreshment Record Confirmation</h3>
              <button
                type="button"
                className="btn-modal-close"
                disabled={submittingNer}
                onClick={() => setNerModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveNerStatus} className="modal-form">
              <p style={{ margin: '0 0 12px', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                Have you successfully uploaded the refreshment record on{' '}
                <a
                  href={nerPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#1a237e', fontWeight: 700 }}
                >
                  {nerPortalUrl}
                </a>
                ?
              </p>
              <div className="form-group">
                <label>Reference / Dispatch No. (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. NER/DISP/2026/04"
                  value={nerRefInput}
                  onChange={(e) => setNerRefInput(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submittingNer}
                  onClick={() => setNerModalOpen(false)}
                >
                  Not Yet
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submittingNer}
                >
                  {submittingNer ? 'Saving…' : 'Yes, Uploaded'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
