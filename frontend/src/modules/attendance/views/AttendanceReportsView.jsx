import { useState, useEffect, useCallback } from 'react';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import Pagination from '../../../components/Pagination/Pagination';
import './AttendanceReportsView.css';

const REPORTS_PAGE_SIZE = 10;

export default function AttendanceReportsView() {
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState(null);
  const [scope, setScope] = useState('current'); // 'current' | 'all'
  const [yearFilter, setYearFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  // Bulk 1-click Parades edit mode state
  const [bulkEditing, setBulkEditing] = useState(false);
  const [draftCounts, setDraftCounts] = useState({}); // { [userId]: string }
  const [savingBulk, setSavingBulk] = useState(false);

  const fetchReports = useCallback(async () => {
    try {
      const res = await api.get('/api/attendance/reports', {
        params: { year: yearFilter, search, scope },
      });
      setReportData(res.data.data);
    } catch (err) {
      console.error('Failed to load reports:', err);
    } finally {
      setLoading(false);
    }
  }, [yearFilter, search, scope]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  useEffect(() => {
    setCurrentPage(1);
  }, [yearFilter, search, scope]);

  const handleScopeChange = (nextScope) => {
    if (nextScope === scope) return;
    if (bulkEditing) {
      setBulkEditing(false);
      setDraftCounts({});
    }
    setScope(nextScope);
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const response = await api.get('/api/attendance/reports/export', {
        params: { year: yearFilter, scope },
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const scopeTag = scope === 'all' ? 'All_Tenure' : 'Current_Year';
      a.download = `NCC_${reportData?.unit || 'Unit'}_Attendance_${scopeTag}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to export CSV report.');
    } finally {
      setExporting(false);
    }
  };

  const enterBulkEdit = () => {
    const initial = {};
    (reportData?.report || []).forEach((c) => {
      initial[String(c.userId)] = String(c.attended);
    });
    setDraftCounts(initial);
    setBulkEditing(true);
  };

  const cancelBulkEdit = () => {
    setBulkEditing(false);
    setDraftCounts({});
  };

  const changedRows = (reportData?.report || []).filter((c) => {
    const raw = draftCounts[String(c.userId)];
    if (raw === undefined || raw === '') return false;
    const num = Math.floor(Number(raw));
    return !Number.isNaN(num) && num !== c.attended;
  });

  const saveBulkEdit = async () => {
    if (changedRows.length === 0) {
      cancelBulkEdit();
      return;
    }

    for (const c of changedRows) {
      const val = Math.floor(Number(draftCounts[String(c.userId)]));
      if (Number.isNaN(val) || val < 0 || val > c.totalSessionsHeld) {
        alert(`Invalid parade count for ${c.name}: must be between 0 and ${c.totalSessionsHeld}.`);
        return;
      }
    }

    setSavingBulk(true);
    try {
      const results = await Promise.all(
        changedRows.map((c) =>
          api
            .patch(`/api/attendance/reports/${c.userId}/parades`, {
              attended: Math.floor(Number(draftCounts[String(c.userId)])),
            })
            .then((r) => r.data?.data)
        )
      );

      const updatedMap = new Map(
        results.filter(Boolean).map((u) => [String(u.userId), u])
      );

      setReportData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          report: (prev.report || []).map((row) => {
            const upd = updatedMap.get(String(row.userId));
            return upd
              ? {
                  ...row,
                  attended: upd.attended,
                  percentage: upd.percentage,
                  isFlagged: upd.isFlagged,
                }
              : row;
          }),
        };
      });

      cancelBulkEdit();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save parade adjustments.');
    } finally {
      setSavingBulk(false);
    }
  };

  if (loading) return <Loader text="Compiling Attendance Analytics…" />;

  const cadets = reportData?.report || [];
  const flaggedCount = cadets.filter((c) => c.isFlagged).length;
  const activeTotalHeld =
    yearFilter !== 'all' && reportData?.yearTotals?.[yearFilter] !== undefined
      ? reportData.yearTotals[yearFilter]
      : reportData?.totalSessionsHeld || 0;

  return (
    <div className="attendance-reports-page">
      <div className="reports-header card">
        <div className="reports-title-row">
          <div>
            <span className="unit-indicator-badge">Battalion Reports &amp; Analytics</span>
            <h1>Parade Attendance Reports</h1>
            <p className="reports-subtext">
              Unit-wide drill attendance percentages, B &amp; C exam qualification tracking, and official headquarters export.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleExportCSV}
            disabled={exporting || cadets.length === 0}
          >
            {exporting ? 'Generating CSV…' : 'Export HQ CSV Report'}
          </button>
        </div>
      </div>

      {/* ── Summary Metrics ─────────────────────────────────── */}
      <div className="reports-metrics-grid">
        <div className="card report-metric-card">
          <div className="metric-label">Total Parades Conducted</div>
          <div className="metric-val">{activeTotalHeld}</div>
          <div className="metric-hint">
            {scope === 'all'
              ? 'All closed parades across tenure'
              : yearFilter === 'all'
              ? 'Current training year since 1 April'
              : `Year ${yearFilter} parades since 1 April`}
          </div>
        </div>

        <div className="card report-metric-card">
          <div className="metric-label">Enrolled Cadets</div>
          <div className="metric-val">{reportData?.cadetCount || 0}</div>
          <div className="metric-hint">Active nominal roll count</div>
        </div>

        <div className="card report-metric-card">
          <div className="metric-label">Attendance Threshold</div>
          <div className="metric-val">{reportData?.minAttendancePercent || 75}%</div>
          <div className="metric-hint">Mandatory for certificate exams</div>
        </div>

        <div className="card report-metric-card">
          <div className="metric-label">Cadets with Shortage (&lt;75%)</div>
          <div className={`metric-val ${flaggedCount > 0 ? 'text-danger' : 'text-success'}`}>
            {flaggedCount}
          </div>
          <div className="metric-hint">Ineligible for B/C exams</div>
        </div>
      </div>

      {/* ── Reports Table with Filters ─────────────────────── */}
      <div className="card reports-table-card">
        <div className="card-header reports-filter-header">
          <div>
            <h2>Unit Cadet Attendance Roll</h2>
            <span className="count-sub">{cadets.length} Records</span>
          </div>

          <div className="reports-filters">
            <div className="reports-scope-toggle" role="group" aria-label="Attendance scope">
              <button
                type="button"
                className={`reports-scope-btn${scope === 'current' ? ' active' : ''}`}
                onClick={() => handleScopeChange('current')}
              >
                This Year
              </button>
              <button
                type="button"
                className={`reports-scope-btn${scope === 'all' ? ' active' : ''}`}
                onClick={() => handleScopeChange('all')}
              >
                All Tenure
              </button>
            </div>

            {bulkEditing && scope === 'current' && (
              <>
                <button
                  type="button"
                  onClick={saveBulkEdit}
                  disabled={savingBulk || changedRows.length === 0}
                  style={{
                    background: '#16a34a',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '7px',
                    padding: '7px 14px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: savingBulk || changedRows.length === 0 ? 'not-allowed' : 'pointer',
                    opacity: changedRows.length === 0 ? 0.55 : 1,
                  }}
                >
                  {savingBulk ? 'Saving…' : `Save Changes (${changedRows.length})`}
                </button>
                <button
                  type="button"
                  onClick={cancelBulkEdit}
                  disabled={savingBulk}
                  className="btn btn-outline"
                  style={{ padding: '6px 12px', fontSize: '0.84rem' }}
                >
                  Cancel
                </button>
              </>
            )}

            <input
              type="text"
              placeholder="Filter Name / Regt No…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="reports-search-input"
            />

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="reports-select"
            >
              <option value="all">All Cadet Batches</option>
              <option value="1">1st Year Cadets</option>
              <option value="2">2nd Year Cadets</option>
              <option value="3">3rd Year Cadets</option>
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="reports-table">
            <thead>
              <tr>
                <th>Reg. No.</th>
                <th>Name</th>
                <th>Year</th>
                <th>Department</th>
                <th>
                  {bulkEditing || scope === 'all' ? (
                    <span title={scope === 'all' ? 'Switch to This Year to edit parade counts' : undefined}>
                      Parades
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={enterBulkEdit}
                      disabled={cadets.length === 0}
                      title="Edit parades attended for all rows"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        font: 'inherit',
                        fontWeight: 700,
                        color: '#1a237e',
                        cursor: cadets.length === 0 ? 'default' : 'pointer',
                      }}
                    >
                      <span>Parades</span>
                      <span style={{ fontSize: '0.82rem' }}>✎</span>
                    </button>
                  )}
                </th>
                <th>Att. %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const totalPages = Math.max(1, Math.ceil(cadets.length / REPORTS_PAGE_SIZE));
                const safePage = Math.min(currentPage, totalPages);
                const pageCadets = cadets.slice(
                  (safePage - 1) * REPORTS_PAGE_SIZE,
                  safePage * REPORTS_PAGE_SIZE
                );
                return pageCadets.map((c) => {
                const key = String(c.userId);
                const rawDraft = draftCounts[key];
                const draftNum =
                  bulkEditing && rawDraft !== undefined && rawDraft !== ''
                    ? Math.max(0, Math.min(c.totalSessionsHeld, Math.floor(Number(rawDraft))))
                    : c.attended;
                const livePct =
                  c.totalSessionsHeld === 0
                    ? null
                    : Math.round((draftNum / c.totalSessionsHeld) * 100);
                const minPct = reportData?.minAttendancePercent || 75;
                const displayPct = bulkEditing ? livePct : c.percentage;
                const hasClasses = c.totalSessionsHeld > 0 && displayPct !== null;
                const liveFlagged = hasClasses ? (bulkEditing ? livePct < minPct : c.isFlagged) : false;
                const isModified = bulkEditing && draftNum !== c.attended;

                return (
                  <tr
                    key={c.userId}
                    style={isModified ? { background: '#eef2ff' } : undefined}
                  >
                    <td><code>{c.regimentalNo}</code></td>
                    <td><strong>{c.name}</strong></td>
                    <td>Year {c.year}</td>
                    <td>{c.department || '—'}</td>
                    <td>
                      {bulkEditing ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <input
                            type="number"
                            min={0}
                            max={c.totalSessionsHeld}
                            value={rawDraft ?? ''}
                            disabled={savingBulk}
                            onChange={(e) =>
                              setDraftCounts((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            style={{
                              width: '60px',
                              padding: '4px 6px',
                              border: isModified ? '1.5px solid #1a237e' : '1px solid #cbd5e1',
                              borderRadius: '6px',
                              fontWeight: 700,
                              fontSize: '0.86rem',
                            }}
                          />
                          <span>/ {c.totalSessionsHeld}</span>
                        </div>
                      ) : (
                        <span>
                          <strong>{c.attended}</strong> / {c.totalSessionsHeld}
                        </span>
                      )}
                    </td>
                    <td>
                      {hasClasses ? (
                        <span className={`pct-value ${liveFlagged ? 'text-danger' : 'text-success'}`}>
                          {displayPct}%
                        </span>
                      ) : (
                        <span style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 500 }}>
                          No Classes Yet
                        </span>
                      )}
                    </td>
                    <td>
                      {!hasClasses ? (
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '999px',
                            background: '#f1f5f9',
                            color: '#64748b',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                          }}
                        >
                          No Classes Yet
                        </span>
                      ) : liveFlagged ? (
                        <span className="badge-flagged">Flagged (&lt; 75%)</span>
                      ) : (
                        <span className="badge-eligible">Eligible</span>
                      )}
                    </td>
                  </tr>
                );
                });
              })()}
              {cadets.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '32px' }}>
                    No cadets found matching search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalItems={cadets.length}
          pageSize={REPORTS_PAGE_SIZE}
          onPageChange={setCurrentPage}
          itemLabel="cadets"
        />
      </div>
    </div>
  );
}

