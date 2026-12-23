import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import { compressImage, COMPRESSION_PROFILES } from '../../../shared/utils/mediaCompressor';
import './RefreshmentLedgerView.css';

// Formats timestamp strictly as "DD/MM/YY & HH-HH am/pm" (e.g. "12/11/26 & 10-12 am")
function formatDateTime(dateStr, startTime, endTime) {
  if (!dateStr) return '—';
  
  // Format Date as DD/MM/YY
  let formattedDate = '';
  try {
    const parts = String(dateStr).split('-');
    if (parts.length === 3) {
      // YYYY-MM-DD -> DD/MM/YY
      const yy = parts[0].slice(-2);
      formattedDate = `${parts[2]}/${parts[1]}/${yy}`;
    } else {
      const d = new Date(dateStr);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = String(d.getFullYear()).slice(-2);
      formattedDate = `${day}/${month}/${year}`;
    }
  } catch {
    formattedDate = dateStr;
  }

  // Format Time slot range: e.g. "10-12 am" or "06-08 am"
  let timeStr = '06-08 am';
  if (startTime) {
    try {
      const startD = new Date(startTime);
      const endD = endTime ? new Date(endTime) : null;
      
      const sH24 = startD.getHours();
      const sMeridiem = sH24 >= 12 ? 'pm' : 'am';
      const sH12 = sH24 % 12 || 12;

      if (endD) {
        const eH24 = endD.getHours();
        const eMeridiem = eH24 >= 12 ? 'pm' : 'am';
        const eH12 = eH24 % 12 || 12;

        if (sMeridiem === eMeridiem) {
          timeStr = `${String(sH12).padStart(2, '0')}-${String(eH12).padStart(2, '0')} ${sMeridiem}`;
        } else {
          timeStr = `${String(sH12).padStart(2, '0')} ${sMeridiem} - ${String(eH12).padStart(2, '0')} ${eMeridiem}`;
        }
      } else {
        // Default 2-hour parade session window
        const eH24 = (sH24 + 2) % 24;
        const eMeridiem = eH24 >= 12 ? 'pm' : 'am';
        const eH12 = eH24 % 12 || 12;
        if (sMeridiem === eMeridiem) {
          timeStr = `${String(sH12).padStart(2, '0')}-${String(eH12).padStart(2, '0')} ${sMeridiem}`;
        } else {
          timeStr = `${String(sH12).padStart(2, '0')} ${sMeridiem} - ${String(eH12).padStart(2, '0')} ${eMeridiem}`;
        }
      }
    } catch {
      timeStr = '06-08 am';
    }
  }

  return `${formattedDate} & ${timeStr}`;
}

export default function RefreshmentLedgerView() {
  const { isCTO, isLeadAdmin } = useAuth();
  const canEditStrength = isCTO || isLeadAdmin;
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'R-day' | 'N-day'
  const [editingStrength, setEditingStrength] = useState(false);
  const [strengthDrafts, setStrengthDrafts] = useState({});
  const [savingStrength, setSavingStrength] = useState(false);

  // Geo-location proof image preview modal
  const [previewGeoProof, setPreviewGeoProof] = useState(null);

  // NER Update Modal state
  const [nerModalOpen, setNerModalOpen] = useState(false);
  const [selectedSessionForNer, setSelectedSessionForNer] = useState(null);
  const [nerRefInput, setNerRefInput] = useState('');
  const [submittingNer, setSubmittingNer] = useState(false);

  // Manual Geo-proof upload state (using compression utility)
  const [uploadingSessionId, setUploadingSessionId] = useState(null);

  const fetchLedger = useCallback(async () => {
    try {
      const res = await api.get('/api/attendance/session/history');
      setSessions(Array.isArray(res.data?.data) ? res.data.data : []);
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

      fetchLedger();
    } catch (err) {
      console.error('Failed to upload geo-location proof:', err);
      alert('Failed to upload geo-location proof.');
    } finally {
      setUploadingSessionId(null);
    }
  };

  // Mark NER Upload status
  const handleSaveNerStatus = async (e) => {
    e.preventDefault();
    if (!selectedSessionForNer) return;

    setSubmittingNer(true);
    try {
      await api.post(`/api/attendance/session/${selectedSessionForNer._id}/ner`, {
        nerRefNo: nerRefInput,
      });
      setNerModalOpen(false);
      setNerRefInput('');
      setSelectedSessionForNer(null);
      fetchLedger();
    } catch (err) {
      console.error('Failed to update NER status:', err);
      alert('Failed to update NER status.');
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
              onChange={(e) => setTypeFilter(e.target.value)}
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
              </tr>
            </thead>
            <tbody>
              {filteredSessions.map((s, idx) => (
                <tr key={s._id}>
                  <td>{idx + 1}</td>

                  <td>
                    <span className="datetime-cell">{s.date}</span>
                  </td>

                  <td>{s.venueName}</td>

                  <td>
                    <span
                      className={`ner-status-badge ${s.typeLabel === 'R-day' ? 'badge-pending' : 'badge-uploaded'}`}
                      style={{ fontSize: '0.78rem', padding: '3px 10px' }}
                    >
                      {s.typeLabel}
                    </span>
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
                </tr>
              ))}

              {filteredSessions.length === 0 && (
                <tr>
                  <td colSpan={showProofAndNerCols ? 7 : 5} className="text-center-empty">
                    No closed parade records found for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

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

      {/* ── Modal: Update NER Upload Dispatch ───────────────────────── */}
      {nerModalOpen && (
        <div className="modal-backdrop" onClick={() => setNerModalOpen(false)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>NER Directorate Dispatch Record</h3>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setNerModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveNerStatus} className="modal-form">
              <div className="form-group">
                <label>Dispatch Reference / Letter No. *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. NER/DISP/2026/NOV-04"
                  value={nerRefInput}
                  onChange={(e) => setNerRefInput(e.target.value)}
                />
              </div>

              <div className="modal-actions-center">
                <button
                  type="submit"
                  className="btn btn-primary btn-modal-save"
                  disabled={submittingNer}
                >
                  {submittingNer ? 'Saving…' : 'Mark Uploaded'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
