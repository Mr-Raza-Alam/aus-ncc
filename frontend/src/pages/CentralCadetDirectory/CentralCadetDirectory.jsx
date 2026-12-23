import { useState, useEffect, useCallback } from 'react';
import api from '../../shared/api/axios';
import { useAuth } from '../../shared/auth/AuthContext';
import { useUrlTab } from '../../shared/utils/navigation';
import Loader from '../../components/Loader/Loader';
import Modal from '../../components/Modal/Modal';
import FormInput from '../../components/FormInput/FormInput';
import YearlyPromotionView from '../../modules/attendance/views/YearlyPromotionView';
import './CentralCadetDirectory.css';

function BatchUploadSlot({ year, title, onImportSuccess }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    setFile(selected || null);
    setPreview(null);
    setStatusMsg('');
    setErrorMsg('');
  };

  const handleValidatePreview = async () => {
    if (!file) return;
    setLoading(true);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('year', year);

      const res = await api.post('/api/attendance/roster/import?dryRun=true', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreview(res.data.data);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Validation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!file) return;
    setImporting(true);
    setErrorMsg('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('year', year);

      const res = await api.post('/api/attendance/roster/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setStatusMsg(res.data.message || 'Batch imported successfully.');
      setPreview(null);
      setFile(null);
      if (onImportSuccess) onImportSuccess();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="batch-slot-card">
      <div className="slot-badge">Slot {year} • {title}</div>
      <p className="slot-hint">Upload <code>{year === 1 ? '1st' : year === 2 ? '2nd' : '3rd'}_year_record.csv</code></p>

      <div className="slot-file-row">
        <input
          type="file"
          accept=".csv"
          onChange={handleFileChange}
          className="slot-input"
        />
        <button
          type="button"
          className="btn btn-outline"
          onClick={handleValidatePreview}
          disabled={!file || loading}
        >
          {loading ? 'Reading…' : 'Validate Preview'}
        </button>
      </div>

      {preview && (
        <div className="preview-results-box">
          <div className="preview-summary-text">
            <strong>{year === 1 ? '1st' : year === 2 ? '2nd' : '3rd'} Year:</strong> {preview.totalRows} rows read •{' '}
            <span className="text-success">{preview.validCount} valid</span> •{' '}
            <span className={preview.rejectedCount > 0 ? 'text-danger' : ''}>{preview.rejectedCount} rejected</span>
          </div>

          {preview.rejectedRows && preview.rejectedRows.length > 0 && (
            <div className="rejected-details">
              <strong>Rejected Rows ({preview.rejectedRows.length}):</strong>
              <ul>
                {preview.rejectedRows.slice(0, 5).map((r, i) => (
                  <li key={i}>
                    Row {r.row} ({r.regimentalNo || 'No RegtNo'}): {r.reason}
                  </li>
                ))}
                {preview.rejectedRows.length > 5 && (
                  <li>…and {preview.rejectedRows.length - 5} more</li>
                )}
              </ul>
            </div>
          )}

          <div style={{ marginTop: '12px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleConfirmImport}
              disabled={importing || preview.validCount === 0}
            >
              {importing ? 'Upserting Cadets…' : `Confirm & Import ${preview.validCount} Cadets`}
            </button>
          </div>
        </div>
      )}

      {statusMsg && <div className="slot-status-msg text-success">{statusMsg}</div>}
      {errorMsg && <div className="slot-status-msg text-danger">{errorMsg}</div>}
    </div>
  );
}

export default function CentralCadetDirectory() {
  const { user, isAdmin, activeUnit } = useAuth();
  const [activeTab, handleTabChange] = useUrlTab('directory', ['directory', 'upload', 'promote', 'alumni']);

  const [loading, setLoading] = useState(true);
  const [cadets, setCadets] = useState([]);
  const [alumniList, setAlumniList] = useState([]);
  const [alumniBatch, setAlumniBatch] = useState('all');
  const [alumniSearch, setAlumniSearch] = useState('');
  const [summaryCounts, setSummaryCounts] = useState({
    year1: 0,
    year2: 0,
    year3: 0,
    total: 0,
  });
  const [search, setSearch] = useState('');
  const [filterYear, setFilterYear] = useState('all');
  const [filterRank, setFilterRank] = useState('all');
  const [filterStatus, setFilterStatus] = useState('active');

  // Edit cadet modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingCadet, setEditingCadet] = useState(null);
  const [editRank, setEditRank] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [editSubmitting, setEditSubmitting] = useState(false);

  const currentUnit = isAdmin ? activeUnit : user?.unit || '3AB';
  const unitDisplayName = currentUnit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';

  // Static unit-wide Demography summary (unaffected by table search/year/rank filters)
  const fetchSummaryCounts = useCallback(async () => {
    try {
      const res = await api.get('/api/attendance/roster', {
        params: { status: 'active' },
      });
      const allActive = res.data.data || [];
      setSummaryCounts({
        year1: allActive.filter((c) => c.year === 1 || c.year === '1').length,
        year2: allActive.filter((c) => c.year === 2 || c.year === '2').length,
        year3: allActive.filter((c) => c.year === 3 || c.year === '3').length,
        total: allActive.length,
      });
    } catch (err) {
      console.error('Failed to load unit demography counts:', err);
    }
  }, [currentUnit]);

  const fetchRoster = useCallback(async () => {
    try {
      const res = await api.get('/api/attendance/roster', {
        params: {
          search,
          year: filterYear,
          rank: filterRank,
          status: filterStatus,
        },
      });
      setCadets(res.data.data || []);
    } catch (err) {
      console.error('Failed to load roster:', err);
    } finally {
      setLoading(false);
    }
  }, [search, filterYear, filterRank, filterStatus, currentUnit]);

  const fetchAlumni = useCallback(async () => {
    try {
      const res = await api.get('/api/attendance/alumni');
      setAlumniList(res.data.data || []);
    } catch (err) {
      console.error('Failed to load alumni:', err);
    }
  }, [currentUnit]);

  const refreshAll = useCallback(() => {
    fetchRoster();
    fetchSummaryCounts();
    fetchAlumni();
  }, [fetchRoster, fetchSummaryCounts, fetchAlumni]);

  useEffect(() => {
    fetchSummaryCounts();
    fetchAlumni();
  }, [fetchSummaryCounts, fetchAlumni]);

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster]);

  const openEditModal = (cadet) => {
    setEditingCadet(cadet);
    setEditRank(cadet.rank || 'Cadet');
    setEditDepartment(cadet.department || '');
    setEditPhone(cadet.phone || '');
    setEditStatus(cadet.status || 'active');
    setEditModalOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingCadet) return;
    setEditSubmitting(true);

    try {
      await api.patch(`/api/attendance/roster/${editingCadet._id}`, {
        rank: editRank,
        department: editDepartment,
        phone: editPhone,
        status: editStatus,
      });
      setEditModalOpen(false);
      refreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update cadet.');
    } finally {
      setEditSubmitting(false);
    }
  };

  if (loading) return <Loader text="Loading Central Cadet Directory…" />;

  return (
    <div className="central-directory-page">
      {/* ── Top Section: 60:40 Split (Demography Card & Tab Operations Card) ── */}
      <div className="central-top-grid">
        {/* Card 1 (60%): Service Demography Card */}
        <div className="card central-demography-card">
          <div className="demography-header">
            <div className="demography-icon">👥</div>
            <div>
              <h1 className="demography-title">Cadet Directory Hub</h1>
              <p className="demography-subtext">
                Authoritative institutional master registry of all enrolled SD &amp; SW cadets for {unitDisplayName}.
                Information maintained here dynamically powers Parade Attendance, Camp Nominals, Refreshment Allowances, and Promotion Rosters.
              </p>
            </div>
          </div>
          <div className="demography-stats-row">
            <span className="batch-stat-pill">1st Year: <strong>{summaryCounts.year1}</strong></span>
            <span className="batch-stat-pill">2nd Year: <strong>{summaryCounts.year2}</strong></span>
            <span className="batch-stat-pill">3rd Year: <strong>{summaryCounts.year3}</strong></span>
            <span className="batch-stat-pill total">Total Enrolled: <strong>{summaryCounts.total}</strong></span>
          </div>
        </div>

        {/* Card 2 (40%): Tab Navigation & Operations Deck */}
        <div className="card central-tabdeck-card">
          <div className="tabdeck-header">
            <span className="tabdeck-label">⚙️ Directory Operations</span>
            <span className="tabdeck-hint">Select a module to view</span>
          </div>
          <div className="tabdeck-buttons">
            <button
              type="button"
              className={`tabdeck-btn ${activeTab === 'directory' ? 'active' : ''}`}
              onClick={() => handleTabChange('directory')}
            >
              <div className="tabdeck-btn-left">
                <span className="tabdeck-icon">👥</span>
                <span className="tabdeck-btn-title">Master Cadet Directory</span>
              </div>
              <span className="tabdeck-badge">{summaryCounts.total}</span>
            </button>

            <button
              type="button"
              className={`tabdeck-btn ${activeTab === 'upload' ? 'active' : ''}`}
              onClick={() => handleTabChange('upload')}
            >
              <div className="tabdeck-btn-left">
                <span className="tabdeck-icon">📥</span>
                <span className="tabdeck-btn-title">3-Slot CSV Batch Intake</span>
              </div>
              <span className="tabdeck-arrow">→</span>
            </button>

            <button
              type="button"
              className={`tabdeck-btn ${activeTab === 'promote' ? 'active' : ''}`}
              onClick={() => handleTabChange('promote')}
            >
              <div className="tabdeck-btn-left">
                <span className="tabdeck-icon">🎖️</span>
                <span className="tabdeck-btn-title">1 April Annual Promotion</span>
              </div>
              <span className="tabdeck-arrow">→</span>
            </button>

            <button
              type="button"
              className={`tabdeck-btn ${activeTab === 'alumni' ? 'active' : ''}`}
              onClick={() => handleTabChange('alumni')}
            >
              <div className="tabdeck-btn-left">
                <span className="tabdeck-icon">🎓</span>
                <span className="tabdeck-btn-title">Alumni</span>
              </div>
              <span className="tabdeck-badge">{alumniList.length}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Tab 1: Master Directory & Table ─────────────────── */}
      {activeTab === 'directory' && (
        <div className="card roster-table-card">
          <div className="card-header roster-table-header">
            <div>
              <h2>Master Personnel Registry</h2>
            </div>

            <div className="roster-filter-bar">
              <input
                type="text"
                placeholder="Search Name / Regt No / Dept…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="roster-search-input"
              />

              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="roster-select"
              >
                <option value="all">All Years</option>
                <option value="1">1st Year</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
              </select>

              <select
                value={filterRank}
                onChange={(e) => setFilterRank(e.target.value)}
                className="roster-select"
              >
                <option value="all">All Ranks</option>
                <option value="SUO">SUO</option>
                <option value="JUO">JUO</option>
                <option value="CSM">CSM</option>
                <option value="CQMS">CQMS</option>
                <option value="Sergeant">Sergeant</option>
                <option value="Cadet">Cadet</option>
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="roster-select"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="table-responsive">
            <table className="roster-table">
              <thead>
                <tr>
                  <th>Regimental No</th>
                  <th>Cadet Name</th>
                  <th>Rank</th>
                  <th>Year</th>
                  <th>Gender</th>
                  <th>Department</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {cadets.map((c) => (
                  <tr key={c._id}>
                    <td className="reg-no-cell">{c.regimentalNo}</td>
                    <td><strong>{c.name}</strong></td>
                    <td><span className="rank-badge">{c.rank}</span></td>
                    <td>Year {c.year}</td>
                    <td><span className="gender-tag">{c.gender}</span></td>
                    <td>{c.department || '—'}</td>
                    <td>{c.phone || '—'}</td>
                    <td>
                      <span className={`status-pill ${c.status === 'active' ? 'active' : 'inactive'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-edit-cadet"
                        onClick={() => openEditModal(c)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
                {cadets.length === 0 && (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '36px' }}>
                      <p style={{ marginBottom: '10px', color: 'var(--text-secondary)' }}>
                        No cadet records found in the directory.
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleTabChange('upload')}
                      >
                        Upload CSV Batch Intake →
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Tab 2: 3-Slot Batch Intake ──────────────────────── */}
      {activeTab === 'upload' && (
        <div className="card batch-slots-container">
          <div className="card-header">
            <h2>Three-Batch CSV Intake Slots</h2>
            <p className="text-secondary" style={{ fontSize: '0.85rem' }}>
              Import official student spreadsheets. Each slot strictly validates and assigns the cadet year. Re-imports are safe and update existing details without duplicating records.
            </p>
          </div>

          <div className="batch-slots-grid">
            <BatchUploadSlot
              year={1}
              title="1st Year Cadets Intake"
              onImportSuccess={refreshAll}
            />
            <BatchUploadSlot
              year={2}
              title="2nd Year Cadets Batch"
              onImportSuccess={refreshAll}
            />
            <BatchUploadSlot
              year={3}
              title="3rd Year Cadets Batch"
              onImportSuccess={refreshAll}
            />
          </div>
        </div>
      )}

      {/* ── Tab 3: 1 April Annual Promotion ─────────────────── */}
      {activeTab === 'promote' && <YearlyPromotionView onPromotionComplete={refreshAll} />}

      {/* ── Tab 4: Alumni Archive (Grouped by Tenure Batch) ──── */}
      {activeTab === 'alumni' && (() => {
        const batches = Array.from(
          new Set(alumniList.map((a) => a.tenureBatch || 'Past Batch'))
        ).sort((a, b) => b.localeCompare(a));

        const q = alumniSearch.trim().toLowerCase();
        const visibleAlumni = alumniList.filter((a) => {
          const b = a.tenureBatch || 'Past Batch';
          if (alumniBatch !== 'all' && b !== alumniBatch) return false;
          if (
            q &&
            !`${a.name} ${a.regimentalNo} ${a.department || ''} ${a.serviceSelection || ''}`
              .toLowerCase()
              .includes(q)
          ) {
            return false;
          }
          return true;
        });

        const hasServiceSelection = visibleAlumni.some((a) => Boolean(a.serviceSelection));

        return (
          <div className="card roster-table-card">
            <div className="card-header roster-table-header">
              <div>
                <h2>Alumni List ({visibleAlumni.length})</h2>
              </div>

              <div className="roster-filter-bar">
                <select
                  value={alumniBatch}
                  onChange={(e) => setAlumniBatch(e.target.value)}
                  className="roster-select"
                >
                  <option value="all">All Batches ({alumniList.length})</option>
                  {batches.map((b, idx) => {
                    const cnt = alumniList.filter((a) => (a.tenureBatch || 'Past Batch') === b).length;
                    return (
                      <option key={b} value={b}>
                        Alumni-{idx + 1} ({b}) · {cnt}
                      </option>
                    );
                  })}
                </select>

                <input
                  type="text"
                  placeholder="Search Alumni…"
                  value={alumniSearch}
                  onChange={(e) => setAlumniSearch(e.target.value)}
                  className="roster-search-input"
                />
              </div>
            </div>

            <div className="table-responsive">
              <table className="roster-table">
                <thead>
                  <tr>
                    <th>Reg. No.</th>
                    <th>Name</th>
                    <th>Rank</th>
                    <th>Dept.</th>
                    <th>Contact</th>
                    <th>Achievements</th>
                    {hasServiceSelection && <th>Service Selection</th>}
                  </tr>
                </thead>
                <tbody>
                  {visibleAlumni.map((a) => {
                    const contact = a.phone || a.email || '—';
                    const ach =
                      Array.isArray(a.achievements) && a.achievements.length > 0
                        ? a.achievements.join(', ')
                        : typeof a.achievements === 'string' && a.achievements
                        ? a.achievements
                        : '—';
                    return (
                      <tr key={a._id}>
                        <td><code>{a.regimentalNo}</code></td>
                        <td><strong>{a.name}</strong></td>
                        <td><span className="rank-badge">{a.rank || 'Cadet'}</span></td>
                        <td>{a.department || '—'}</td>
                        <td>{contact}</td>
                        <td>{ach}</td>
                        {hasServiceSelection && (
                          <td>
                            {a.serviceSelection ? (
                              <span style={{ fontWeight: 700, color: '#15803d' }}>
                                {a.serviceSelection}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {visibleAlumni.length === 0 && (
                    <tr>
                      <td colSpan={hasServiceSelection ? 7 : 6} style={{ textAlign: 'center', padding: '32px' }}>
                        No alumni records found for this batch.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ── Edit Cadet Modal ────────────────────────────────── */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={`Edit Cadet: ${editingCadet?.name || ''}`}
      >
        <form onSubmit={handleEditSubmit} className="edit-cadet-form">
          <div className="form-group">
            <label className="form-label">Service Rank</label>
            <select
              className="form-input"
              value={editRank}
              onChange={(e) => setEditRank(e.target.value)}
            >
              <option value="Cadet">Cadet</option>
              <option value="Lance Corporal">Lance Corporal</option>
              <option value="Corporal">Corporal</option>
              <option value="Sergeant">Sergeant</option>
              <option value="CQMS">CQMS</option>
              <option value="CSM">CSM</option>
              <option value="JUO">JUO</option>
              <option value="SUO">SUO</option>
            </select>
          </div>

          <FormInput
            label="Department / Course"
            name="dept"
            type="text"
            value={editDepartment}
            onChange={(e) => setEditDepartment(e.target.value)}
          />

          <FormInput
            label="Contact Phone"
            name="phone"
            type="text"
            value={editPhone}
            onChange={(e) => setEditPhone(e.target.value)}
          />

          <div className="form-group">
            <label className="form-label">Enrollment Status</label>
            <select
              className="form-input"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="graduated">Graduated / Alumni</option>
              <option value="discharged">Discharged</option>
            </select>
          </div>

          <div className="modal-actions" style={{ marginTop: '16px', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={editSubmitting}
            >
              {editSubmitting ? 'Saving Changes…' : 'Save Changes'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setEditModalOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

