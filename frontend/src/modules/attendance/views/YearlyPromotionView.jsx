import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../../shared/api/axios';
import { useAuth } from '../../../shared/auth/AuthContext';
import Loader from '../../../components/Loader/Loader';
import Modal from '../../../components/Modal/Modal';
import Pagination from '../../../components/Pagination/Pagination';
import './YearlyPromotionView.css';

const PROMO_PAGE_SIZE = 10;

export default function YearlyPromotionView({ onPromotionComplete }) {
  const { activeUnit } = useAuth();
  const [loading, setLoading] = useState(true);
  const [previewData, setPreviewData] = useState(null);
  const [excludedIds, setExcludedIds] = useState(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [cohortPages, setCohortPages] = useState({ first: 1, second: 1, third: 1 });
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [notifyByEmail, setNotifyByEmail] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [resultMsg, setResultMsg] = useState('');

  const fetchPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/attendance/promote/preview');
      setPreviewData(res.data.data);
      setExcludedIds(new Set());
    } catch (err) {
      console.error('Failed to load promotion preview:', err);
    } finally {
      setLoading(false);
    }
  }, [activeUnit]);

  useEffect(() => {
    fetchPreview();
  }, [fetchPreview]);

  useEffect(() => {
    setCohortPages({ first: 1, second: 1, third: 1 });
  }, [searchQuery, activeUnit]);

  const cohorts = useMemo(
    () => ({
      firstToSecond: previewData?.preview?.firstToSecond || [],
      secondToThird: previewData?.preview?.secondToThird || [],
      thirdToAlumni: previewData?.preview?.thirdToAlumni || [],
    }),
    [previewData]
  );

  const selectedCounts = useMemo(() => {
    const first = cohorts.firstToSecond.filter((c) => !excludedIds.has(String(c.id))).length;
    const second = cohorts.secondToThird.filter((c) => !excludedIds.has(String(c.id))).length;
    const third = cohorts.thirdToAlumni.filter((c) => !excludedIds.has(String(c.id))).length;
    const totalAvailable =
      cohorts.firstToSecond.length +
      cohorts.secondToThird.length +
      cohorts.thirdToAlumni.length;
    const totalSelected = first + second + third;
    return {
      firstToSecond: first,
      secondToThird: second,
      thirdToAlumni: third,
      totalSelected,
      totalAvailable,
      retainedCount: totalAvailable - totalSelected,
    };
  }, [cohorts, excludedIds]);

  const toggleCadetSelection = (id) => {
    const key = String(id);
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleCohortAll = (list) => {
    const allChecked = list.every((c) => !excludedIds.has(String(c.id)));
    setExcludedIds((prev) => {
      const next = new Set(prev);
      list.forEach((c) => {
        const key = String(c.id);
        if (allChecked) {
          next.add(key);
        } else {
          next.delete(key);
        }
      });
      return next;
    });
  };

  const handleExecutePromotion = async () => {
    setExecuting(true);
    setResultMsg('');
    try {
      const res = await api.post('/api/attendance/promote', {
        excludedIds: Array.from(excludedIds),
        notifyByEmail,
      });
      const promoted = res.data?.data?.promotedCounts?.totalAffected ?? selectedCounts.totalSelected;
      const retained = res.data?.data?.promotedCounts?.retainedCount ?? selectedCounts.retainedCount;
      const mailInfo = res.data?.data?.emailNotification;
      const mailSuffix = mailInfo
        ? mailInfo.error
          ? ` Email alert failed: ${mailInfo.error}`
          : ` Email sent to ${mailInfo.sent} cadet(s)${mailInfo.skipped ? ` (${mailInfo.skipped} skipped)` : ''}.`
        : '';
      setResultMsg(
        `Promotion completed: ${promoted} cadet(s) promoted${retained > 0 ? `, ${retained} retained in current year` : ''}.${mailSuffix}`
      );
      setNotifyByEmail(false);
      setConfirmModalOpen(false);
      await fetchPreview();
      if (onPromotionComplete) onPromotionComplete();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to execute promotion.');
    } finally {
      setExecuting(false);
    }
  };

  if (loading) return <Loader text="Generating 1st April Promotion Preview…" />;

  const q = searchQuery.trim().toLowerCase();
  const filterBySearch = (list) =>
    !q
      ? list
      : list.filter(
          (c) =>
            c.name?.toLowerCase().includes(q) ||
            c.regimentalNo?.toLowerCase().includes(q)
        );

  const renderCohortColumn = (pageKey, title, fullList, targetLabel) => {
    const filteredList = filterBySearch(fullList);
    const totalPages = Math.max(1, Math.ceil(filteredList.length / PROMO_PAGE_SIZE));
    const safePage = Math.min(cohortPages[pageKey] || 1, totalPages);
    const pageItems = filteredList.slice(
      (safePage - 1) * PROMO_PAGE_SIZE,
      safePage * PROMO_PAGE_SIZE
    );
    const selectedInCol = fullList.filter((c) => !excludedIds.has(String(c.id))).length;
    const allChecked = fullList.length > 0 && selectedInCol === fullList.length;

    return (
      <div className="cohort-col">
        <div className="cohort-col-header">
          <div>
            <h3>{title}</h3>
            <span className="cohort-col-count">
              {selectedInCol} of {fullList.length} selected ({targetLabel})
            </span>
          </div>
          {fullList.length > 0 && (
            <button
              type="button"
              className="cohort-toggle-all-btn"
              onClick={() => toggleCohortAll(fullList)}
            >
              {allChecked ? 'Uncheck All' : 'Select All'}
            </button>
          )}
        </div>

        <div className="cohort-list">
          {pageItems.map((c) => {
            const isSelected = !excludedIds.has(String(c.id));
            return (
              <label
                key={c.id}
                className={`cohort-item cohort-check-row ${
                  isSelected ? 'cohort-item--selected' : 'cohort-item--retained'
                }`}
              >
                <div className="cohort-check-left">
                  <input
                    type="checkbox"
                    className="cohort-checkbox"
                    checked={isSelected}
                    onChange={() => toggleCadetSelection(c.id)}
                  />
                  <div className="cohort-cadet-meta">
                    <strong>{c.name}</strong>
                    <span>{c.regimentalNo}</span>
                  </div>
                </div>
              </label>
            );
          })}
          {filteredList.length === 0 && (
            <div className="cohort-empty">
              {q ? 'No matching cadet found.' : 'No eligible cadets found in this cohort.'}
            </div>
          )}
        </div>

        <Pagination
          currentPage={safePage}
          totalItems={filteredList.length}
          pageSize={PROMO_PAGE_SIZE}
          onPageChange={(nextPage) =>
            setCohortPages((prev) => ({ ...prev, [pageKey]: nextPage }))
          }
          itemLabel="cadets"
        />
      </div>
    );
  };

  return (
    <div className="promotion-page">
      {resultMsg && <div className="alert-box alert-success">{resultMsg}</div>}

      {/* ── Main Split Layout: Left Summary (20%) | Right Dry-Run Preview (80%) ── */}
      <div className="promotion-main-grid">
        {/* Left Card: Compact Cohort Summary + Bottom Promote Button */}
        <aside className="card promo-summary-panel">
          <div className="promo-summary-top">
            <span className="promo-panel-tag">1st April Milestone</span>
            <h2>Summary</h2>
          </div>

          <div className="promo-summary-list">
            <div className="promo-summary-row">
              <div className="promo-row-text">
                <span className="promo-shift-name">1st → 2nd Year</span>
                <span className="promo-shift-sub">Next training year</span>
              </div>
              <span className="promo-row-count">
                {selectedCounts.firstToSecond} / {cohorts.firstToSecond.length}
              </span>
            </div>

            <div className="promo-summary-row">
              <div className="promo-row-text">
                <span className="promo-shift-name">2nd → 3rd Year</span>
                <span className="promo-shift-sub">Senior leadership year</span>
              </div>
              <span className="promo-row-count">
                {selectedCounts.secondToThird} / {cohorts.secondToThird.length}
              </span>
            </div>

            <div className="promo-summary-row">
              <div className="promo-row-text">
                <span className="promo-shift-name">3rd → Alumni</span>
                <span className="promo-shift-sub">Archived read-only</span>
              </div>
              <span className="promo-row-count">
                {selectedCounts.thirdToAlumni} / {cohorts.thirdToAlumni.length}
              </span>
            </div>
          </div>

          <div className="promo-summary-footer">
            <div className="promo-footer-stat">
              <span>Ready to Promote</span>
              <strong className="promo-footer-ready">{selectedCounts.totalSelected}</strong>
            </div>
            <div className="promo-footer-stat">
              <span>Retained</span>
              <strong className="promo-footer-retained">{selectedCounts.retainedCount}</strong>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-promote-bottom"
              onClick={() => setConfirmModalOpen(true)}
              disabled={selectedCounts.totalSelected === 0}
            >
              Promote Selected ({selectedCounts.totalSelected})
            </button>
          </div>
        </aside>

        {/* Right Card: Dry-Run Transition Preview with Checkboxes */}
        <div className="card promo-preview-card">
          <div
            className="card-header"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div>
              <h2>Dry-Run Transition Preview</h2>
              <p className="text-secondary" style={{ fontSize: '0.85rem' }}>
                Checked cadets will be promoted. Uncheck any cadet to retain them in their current year.
              </p>
            </div>
            <input
              type="text"
              className="form-input"
              placeholder="Search by Name or Reg. No…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ maxWidth: '260px', width: '100%' }}
            />
          </div>

          <div className="cohort-columns-grid">
            {renderCohortColumn('first', '1st → 2nd Year', cohorts.firstToSecond, 'Year 2')}
            {renderCohortColumn('second', '2nd → 3rd Year', cohorts.secondToThird, 'Year 3')}
            {renderCohortColumn('third', '3rd → Alumni', cohorts.thirdToAlumni, 'Alumni')}
          </div>
        </div>
      </div>

      {/* ── Confirmation Modal ─────────────────────────────── */}
      <Modal
        isOpen={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="Confirm 1st April Annual Cadet Promotion"
      >
        <p style={{ lineHeight: '1.5', color: '#334155' }}>
          You are about to promote <strong>{selectedCounts.totalSelected}</strong> selected cadet(s):
        </p>
        <ul style={{ margin: '12px 0 16px 20px', fontSize: '0.9rem', color: '#334155' }}>
          <li>• <strong>{selectedCounts.firstToSecond}</strong> 1st Year Cadets → 2nd Year</li>
          <li>• <strong>{selectedCounts.secondToThird}</strong> 2nd Year Cadets → 3rd Year</li>
          <li>• <strong>{selectedCounts.thirdToAlumni}</strong> 3rd Year Cadets → Alumni</li>
          {selectedCounts.retainedCount > 0 && (
            <li style={{ color: '#b45309', marginTop: '6px' }}>
              • <strong>{selectedCounts.retainedCount}</strong> unchecked cadet(s) will remain in their current year.
            </li>
          )}
        </ul>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          This action promotes selected cadets and starts a fresh training year on the Attendance Board. Do you wish to proceed?
        </p>

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            fontSize: '0.875rem',
            color: '#1e293b',
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '10px 12px',
            marginTop: '14px',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={notifyByEmail}
            onChange={(e) => setNotifyByEmail(e.target.checked)}
            style={{ marginTop: '3px' }}
          />
          <span>
            Also send <strong>promotion emails (BCC by cohort)</strong> to all{' '}
            <strong>{selectedCounts.totalSelected}</strong> promoted / alumni cadet(s)
          </span>
        </label>

        <div className="modal-actions" style={{ marginTop: '20px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleExecutePromotion}
            disabled={executing}
          >
            {executing ? 'Executing Promotion…' : 'Confirm & Promote Selected'}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setConfirmModalOpen(false)}
            disabled={executing}
          >
            Cancel
          </button>
        </div>
      </Modal>
    </div>
  );
}
