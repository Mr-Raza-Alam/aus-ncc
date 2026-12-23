import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { eventsApi } from '../../events/services/eventsApi';
import { useAuth } from '../../../shared/auth/AuthContext';
import Loader from '../../../components/Loader/Loader';
import './CadetNominationsView.css';

function cleanTitle(str = '') {
  return String(str).replace(/\s*[—–]\s*/g, ': ');
}

function formatDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function calcDays(startDate, endDate, fallback) {
  if (fallback && Number(fallback) > 0) return Number(fallback);
  if (!startDate || !endDate) return null;
  const s = new Date(startDate).getTime();
  const e = new Date(endDate).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return null;
  return Math.max(1, Math.round((e - s) / (24 * 60 * 60 * 1000)) + 1);
}

function campStatusLabel(st) {
  const map = {
    applied: 'Applied',
    nominated: 'Selected',
    standby: 'Waiting',
    rejected: 'Not Selected',
    attended: 'Attended',
    absent: 'Absent',
  };
  return map[st] || 'Not Applied';
}

export default function CadetNominationsView() {
  const { user } = useAuth();
  const isFirstYear = String(user?.year) === '1' || user?.year === 1;

  const [subTab, setSubTab] = useState(isFirstYear ? 'events' : 'camps'); // 'camps' | 'events'
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null); // { type, text }

  const [camps, setCamps] = useState([]);
  const [claims, setClaims] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedRoles, setSelectedRoles] = useState({}); // { [eventId]: roleName }
  const [busyId, setBusyId] = useState('');

  // Past Camp Claim modal (NO Experience field)
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimForm, setClaimForm] = useState({
    campName: '',
    datesRange: '',
    location: '',
    achievements: '',
  });

  // Post-Camp Achievements modal (NO Experience field)
  const [feedbackCamp, setFeedbackCamp] = useState(null);
  const [achievementsText, setAchievementsText] = useState('');

  const showNotice = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [campsRes, claimsRes, eventsRes] = await Promise.allSettled([
        isFirstYear ? Promise.resolve({ data: [] }) : eventsApi.getNotices({ status: 'all' }),
        isFirstYear ? Promise.resolve({ data: [] }) : eventsApi.getClaims('all'),
        eventsApi.getInstitutionalEvents({ status: 'approved_published' }),
      ]);

      if (campsRes.status === 'fulfilled') {
        setCamps(campsRes.value?.data || []);
      }
      if (claimsRes.status === 'fulfilled') {
        const allClaims = claimsRes.value?.data || [];
        setClaims(
          allClaims.filter(
            (c) => String(c.cadetId) === String(user?._id) || c.regimentalNo === user?.regimentalNo
          )
        );
      }
      if (eventsRes.status === 'fulfilled') {
        setEvents(eventsRes.value?.data || []);
      }
    } catch (err) {
      showNotice('error', err.message || 'Failed to load nominations.');
    } finally {
      setLoading(false);
    }
  }, [isFirstYear, user?._id, user?.regimentalNo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const findMyCampEntry = useCallback(
    (camp) =>
      (camp.applicants || []).find(
        (a) => String(a.cadetId) === String(user?._id) || a.regimentalNo === user?.regimentalNo
      ) || null,
    [user?._id, user?.regimentalNo]
  );

  // Conditional Form column: appears ONLY when at least one camp status is Selected (nominated/attended)
  const showFormColumn = useMemo(
    () =>
      camps.some((c) => {
        const entry = findMyCampEntry(c);
        return entry && ['nominated', 'attended'].includes(entry.status);
      }),
    [camps, findMyCampEntry]
  );

  const handleApplyCamp = async (camp) => {
    if (!window.confirm(`Confirm your interest to apply for "${cleanTitle(camp.title)}"?`)) return;
    setBusyId(camp._id);
    try {
      await eventsApi.applyForCamp(camp._id, {});
      showNotice('success', `Applied for ${cleanTitle(camp.title)}.`);
      await loadData();
    } catch (err) {
      showNotice('error', err.message || 'Could not apply for camp.');
    } finally {
      setBusyId('');
    }
  };

  const handleToggleCampForm = async (camp, nextVal) => {
    setBusyId(`form_${camp._id}`);
    try {
      const res = await eventsApi.markCampFormSubmitted(camp._id, nextVal);
      showNotice('success', res?.message || 'Camp form status updated.');
      await loadData();
    } catch (err) {
      showNotice('error', err.message || 'Could not update camp form status.');
    } finally {
      setBusyId('');
    }
  };

  const handleClaimSubmit = async (e) => {
    e.preventDefault();
    if (!claimForm.campName.trim()) return;
    setBusyId('claim');
    try {
      await eventsApi.claimPastCamp({
        campName: claimForm.campName.trim(),
        datesRange: claimForm.datesRange.trim(),
        location: claimForm.location.trim() || 'Silchar',
        achievements: claimForm.achievements.trim(),
        campType: 'ANNUAL_TRAINING',
        yearAttended: new Date().getFullYear() - 1,
      });
      showNotice('success', 'Past camp claim submitted for Admin verification.');
      setShowClaimModal(false);
      setClaimForm({ campName: '', datesRange: '', location: '', achievements: '' });
      await loadData();
    } catch (err) {
      showNotice('error', err.message || 'Failed to submit camp claim.');
    } finally {
      setBusyId('');
    }
  };

  const handleAchievementsSubmit = async (e) => {
    e.preventDefault();
    if (!feedbackCamp) return;
    setBusyId('feedback');
    try {
      await eventsApi.submitPostCampFeedback(feedbackCamp._id, {
        achievements: achievementsText.trim(),
      });
      showNotice('success', 'Camp achievements submitted for verification.');
      setFeedbackCamp(null);
      setAchievementsText('');
      await loadData();
    } catch (err) {
      showNotice('error', err.message || 'Failed to save achievements.');
    } finally {
      setBusyId('');
    }
  };

  const getEventRolesWithCounts = (ev) => {
    const quotas =
      Array.isArray(ev.roleQuotas) && ev.roleQuotas.length > 0
        ? ev.roleQuotas
        : (ev.availableRoles || []).map((r) => ({ roleName: r, neededStrength: 0 }));

    const vols = ev.volunteers || [];
    return quotas.map((q) => {
      const filled = vols.filter(
        (v) =>
          (v.assignedRole || v.rolePreference || '').toLowerCase() ===
            (q.roleName || '').toLowerCase() && v.status !== 'rejected'
      ).length;
      const cap = Number(q.neededStrength) || 0;
      const isFull = cap > 0 && filled >= cap;
      return { roleName: q.roleName, filled, cap, isFull };
    });
  };

  const handleApplyEvent = async (ev) => {
    const roles = getEventRolesWithCounts(ev);
    const chosenRole = selectedRoles[ev._id] || '';
    if (roles.length > 0 && !chosenRole) {
      showNotice('error', 'Please select an available role from the dropdown first.');
      return;
    }
    const roleObj = roles.find((r) => r.roleName === chosenRole);
    if (roleObj?.isFull) {
      showNotice('error', `"${chosenRole}" is already full. Please select another role.`);
      return;
    }

    if (!window.confirm(`Volunteer for "${cleanTitle(ev.title)}"${chosenRole ? ` as ${chosenRole}` : ''}?`)) {
      return;
    }

    setBusyId(`ev_${ev._id}`);
    try {
      await eventsApi.volunteerForEvent(ev._id, chosenRole || 'General Volunteer');
      showNotice('success', `Volunteered for ${cleanTitle(ev.title)}.`);
      await loadData();
    } catch (err) {
      showNotice('error', err.message || 'Failed to submit event interest.');
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <Loader text="Loading Nominations…" />;

  return (
    <div className="cnom-wrap">
      <div className="cnom-toolbar">
        <div className="cnom-tabs">
          <button
            type="button"
            className={`cnom-tab ${subTab === 'camps' ? 'active' : ''}`}
            onClick={() => setSubTab('camps')}
          >
            Camps ({isFirstYear ? 0 : camps.length})
          </button>
          <button
            type="button"
            className={`cnom-tab ${subTab === 'events' ? 'active' : ''}`}
            onClick={() => setSubTab('events')}
          >
            Events ({events.length})
          </button>
        </div>

        {subTab === 'camps' && !isFirstYear && (
          <button
            type="button"
            className="cnom-btn-outline"
            onClick={() => setShowClaimModal(true)}
          >
            + Claim Past Camp
          </button>
        )}
      </div>

      {banner && <div className={`cnom-alert ${banner.type}`}>{banner.text}</div>}

      {/* ── Sub-Tab 1: Camps Table ─────────────────────────────────────── */}
      {subTab === 'camps' && (
        <>
          {isFirstYear ? (
            <div className="cnom-info-card">
              Camp nominations open from <strong>2nd Year (B-Certificate)</strong> onwards. You can participate in campus events under the <strong>Events</strong> tab!
            </div>
          ) : (
            <div className="cnom-table-wrap">
              <table className="cnom-table">
                <thead>
                  <tr>
                    <th>Camp</th>
                    <th>Date</th>
                    <th>Location</th>
                    <th>Vacancy</th>
                    <th>Apply</th>
                    <th>Status</th>
                    {showFormColumn && <th>Form</th>}
                  </tr>
                </thead>
                <tbody>
                  {camps.length === 0 ? (
                    <tr>
                      <td colSpan={showFormColumn ? 7 : 6} className="cnom-empty-row">
                        No camps have been published for your unit yet.
                      </td>
                    </tr>
                  ) : (
                    camps.map((camp) => {
                      const entry = findMyCampEntry(camp);
                      const status = entry?.status || 'none';
                      const isSelected = ['nominated', 'attended'].includes(status);
                      const isApplied = Boolean(entry);
                      const days = calcDays(camp.startDate, camp.endDate, camp.durationDays);
                      const totalVac =
                        Number(camp.vacancies?.total) ||
                        (Number(camp.vacancies?.sd) || 0) + (Number(camp.vacancies?.sw) || 0);

                      return (
                        <tr key={camp._id}>
                          <td>
                            <div className="cnom-primary-cell">{cleanTitle(camp.title)}</div>
                            {camp.applicationDeadline && !isApplied && (
                              <div className="cnom-sub-cell">
                                Deadline: {formatDate(camp.applicationDeadline)}
                              </div>
                            )}
                          </td>
                          <td>
                            <div>
                              {formatDate(camp.startDate)} to {formatDate(camp.endDate)}
                            </div>
                            {days && <div className="cnom-sub-cell">{days} days</div>}
                          </td>
                          <td>{camp.location || '—'}</td>
                          <td>
                            <div>{totalVac || '—'}</div>
                            {camp.vacancies && (
                              <div className="cnom-sub-cell">
                                SD: {camp.vacancies.sd || 0} / SW: {camp.vacancies.sw || 0}
                              </div>
                            )}
                          </td>
                          <td>
                            <label className="cnom-check-label">
                              <input
                                type="checkbox"
                                className="cnom-checkbox"
                                checked={isApplied}
                                disabled={isApplied || busyId === camp._id || camp.status !== 'published'}
                                onChange={() => handleApplyCamp(camp)}
                              />
                              <span>{isApplied ? 'Applied' : 'Apply'}</span>
                            </label>
                          </td>
                          <td>
                            <span className={`cnom-status ${status}`}>
                              {campStatusLabel(status)}
                            </span>
                            {isSelected && (
                              <div style={{ marginTop: 6 }}>
                                <button
                                  type="button"
                                  className="cnom-btn-outline cnom-btn-sm"
                                  onClick={() => {
                                    setFeedbackCamp(camp);
                                    setAchievementsText(entry?.feedback?.achievements || '');
                                  }}
                                >
                                  {entry?.feedback?.achievements ? 'Edit Achievements' : '+ Achievements'}
                                </button>
                              </div>
                            )}
                          </td>
                          {showFormColumn && (
                            <td>
                              {isSelected ? (
                                <label className="cnom-check-label">
                                  <input
                                    type="checkbox"
                                    className="cnom-checkbox"
                                    checked={Boolean(entry?.isCampFormSubmitted)}
                                    disabled={busyId === `form_${camp._id}`}
                                    onChange={(e) => handleToggleCampForm(camp, e.target.checked)}
                                  />
                                  <span>{entry?.isCampFormSubmitted ? 'Submitted' : 'Submit'}</span>
                                </label>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Compact Past Camp Claims List */}
          {!isFirstYear && claims.length > 0 && (
            <div className="cnom-claims-section">
              <div className="cnom-claims-head">
                <h4>My Past Camp Claims ({claims.length})</h4>
              </div>
              <div className="cnom-table-wrap">
                <table className="cnom-table">
                  <thead>
                    <tr>
                      <th>Camp</th>
                      <th>Dates</th>
                      <th>Location</th>
                      <th>Achievements</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {claims.map((cl) => (
                      <tr key={cl._id}>
                        <td className="cnom-primary-cell">{cl.campName}</td>
                        <td>{cl.datesRange || '—'}</td>
                        <td>{cl.location || '—'}</td>
                        <td>{cl.achievements || '—'}</td>
                        <td>
                          <span className={`cnom-status ${cl.verifiedByAdmin ? 'nominated' : 'applied'}`}>
                            {cl.verifiedByAdmin ? 'Verified' : 'Pending'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Sub-Tab 2: Events Table (Roles Dropdown with Quota) ────────── */}
      {subTab === 'events' && (
        <div className="cnom-table-wrap">
          <table className="cnom-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Date</th>
                <th>Venue</th>
                <th>Roles</th>
                <th>Apply</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="cnom-empty-row">
                    No published institutional events are open right now.
                  </td>
                </tr>
              ) : (
                events.map((ev) => {
                  const myVol = (ev.volunteers || []).find(
                    (v) => String(v.cadetId) === String(user?._id) || v.regimentalNo === user?.regimentalNo
                  );
                  const roles = getEventRolesWithCounts(ev);
                  const chosen = selectedRoles[ev._id] || myVol?.assignedRole || myVol?.rolePreference || '';
                  const isVol = Boolean(myVol);
                  const statusClass = myVol?.assignedRole
                    ? 'nominated'
                    : isVol
                    ? 'applied'
                    : 'none';
                  const statusText = myVol?.assignedRole
                    ? `Assigned: ${myVol.assignedRole}`
                    : isVol
                    ? 'Volunteered'
                    : 'Not Applied';

                  return (
                    <tr key={ev._id}>
                      <td className="cnom-primary-cell">{cleanTitle(ev.title)}</td>
                      <td>{formatDate(ev.date || ev.eventDate || ev.startDate) || '—'}</td>
                      <td>{ev.venue || '—'}</td>
                      <td>
                        {roles.length === 0 ? (
                          <span className="cnom-sub-cell">General Volunteer</span>
                        ) : (
                          <select
                            className="cnom-role-select"
                            value={chosen}
                            disabled={isVol}
                            onChange={(e) =>
                              setSelectedRoles((prev) => ({ ...prev, [ev._id]: e.target.value }))
                            }
                          >
                            <option value="">Select Role</option>
                            {roles.map((r) => (
                              <option key={r.roleName} value={r.roleName} disabled={r.isFull}>
                                {r.roleName} ({r.filled}/{r.cap || '∞'}){r.isFull ? ' - Full' : ''}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td>
                        <label className="cnom-check-label">
                          <input
                            type="checkbox"
                            className="cnom-checkbox"
                            checked={isVol}
                            disabled={isVol || busyId === `ev_${ev._id}`}
                            onChange={() => handleApplyEvent(ev)}
                          />
                          <span>{isVol ? 'Applied' : 'Apply'}</span>
                        </label>
                      </td>
                      <td>
                        <span className={`cnom-status ${statusClass}`}>{statusText}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Claim Past Camp (No Experience field) */}
      {showClaimModal && (
        <div className="cnom-modal-backdrop" onClick={() => setShowClaimModal(false)}>
          <form
            className="cnom-modal"
            onSubmit={handleClaimSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Claim Past Camp</h3>
            <div className="cnom-field">
              <label>Camp Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. CATC-42"
                value={claimForm.campName}
                onChange={(e) => setClaimForm({ ...claimForm, campName: e.target.value })}
              />
            </div>
            <div className="cnom-field">
              <label>Dates</label>
              <input
                type="text"
                placeholder="e.g. 10 Jan to 19 Jan 2026"
                value={claimForm.datesRange}
                onChange={(e) => setClaimForm({ ...claimForm, datesRange: e.target.value })}
              />
            </div>
            <div className="cnom-field">
              <label>Location</label>
              <input
                type="text"
                placeholder="e.g. Silchar"
                value={claimForm.location}
                onChange={(e) => setClaimForm({ ...claimForm, location: e.target.value })}
              />
            </div>
            <div className="cnom-field">
              <label>Achievements (Medals, Trophies, Awards)</label>
              <textarea
                rows={3}
                placeholder="e.g. Best Firer Gold Medal, Cultural 1st Prize"
                value={claimForm.achievements}
                onChange={(e) => setClaimForm({ ...claimForm, achievements: e.target.value })}
              />
            </div>
            <div className="cnom-modal-actions">
              <button
                type="button"
                className="cnom-btn-outline"
                onClick={() => setShowClaimModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="cnom-btn-primary" disabled={busyId === 'claim'}>
                {busyId === 'claim' ? 'Submitting…' : 'Submit Claim'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Post-Camp Achievements (No Experience field) */}
      {feedbackCamp && (
        <div className="cnom-modal-backdrop" onClick={() => setFeedbackCamp(null)}>
          <form
            className="cnom-modal"
            onSubmit={handleAchievementsSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Camp Achievements: {cleanTitle(feedbackCamp.title)}</h3>
            <div className="cnom-field">
              <label>Achievements (Medals, Trophies, Awards, Certificates)</label>
              <textarea
                rows={3}
                required
                placeholder="e.g. Best Cadet, Firing Silver, Guard Commander"
                value={achievementsText}
                onChange={(e) => setAchievementsText(e.target.value)}
              />
            </div>
            <div className="cnom-modal-actions">
              <button
                type="button"
                className="cnom-btn-outline"
                onClick={() => setFeedbackCamp(null)}
              >
                Cancel
              </button>
              <button type="submit" className="cnom-btn-primary" disabled={busyId === 'feedback'}>
                {busyId === 'feedback' ? 'Saving…' : 'Save Achievements'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
