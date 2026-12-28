import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../shared/auth/AuthContext';
import { PORTAL_SERVICES } from '../../shared/auth/permissions';
import adminsApi from './adminsApi';
import './RoleManagementTab.css';

const DEFAULT_ADD_SERVICES = ['cadets', 'attendance', 'camps_events', 'learning', 'gallery'];

const ROLE_LABEL = {
  lead_admin: 'Lead Admin',
  cto: 'CTO',
  suo: 'SUO',
};

export default function RoleManagementTab({ onNotice }) {
  const { user, isLeadAdmin } = useAuth();
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');

  // Shared Add Officer / Handover Modal
  const [modalMode, setModalMode] = useState(null); // null | 'add' | 'handover'
  const [handoverSource, setHandoverSource] = useState(null);
  const [savingOfficer, setSavingOfficer] = useState(false);
  const [officerForm, setOfficerForm] = useState({
    name: '',
    email: '',
    unit: '3AB',
    role: 'cto',
  });

  // Service Access Modal
  const [accessTarget, setAccessTarget] = useState(null);
  const [checkedServices, setCheckedServices] = useState([]);
  const [savingAccess, setSavingAccess] = useState(false);

  // Confirm Cancel Handover / Suspend
  const [busyId, setBusyId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (isLeadAdmin) {
        const res = await adminsApi.listAdmins();
        setOfficers(Array.isArray(res?.data) ? res.data : []);
      } else {
        const res = await adminsApi.getMyRecord();
        setOfficers(res?.data ? [res.data] : []);
      }
    } catch (err) {
      onNotice?.('error', err?.response?.data?.message || err.message || 'Failed to load officer accounts.');
    } finally {
      setLoading(false);
    }
  }, [isLeadAdmin, onNotice]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredOfficers = useMemo(() => {
    if (!isLeadAdmin) return officers;
    return officers.filter((o) => {
      const isLeadRow = o.primaryRole === 'lead_admin';
      const unitOk = unitFilter === 'ALL' || isLeadRow || o.unit === unitFilter;
      const roleOk = roleFilter === 'ALL' || isLeadRow || o.primaryRole === roleFilter;
      return unitOk && roleOk;
    });
  }, [officers, isLeadAdmin, unitFilter, roleFilter]);

  const pendingHandovers = useMemo(() => {
    return officers.filter((o) => o.status === 'pending' && o.handedOverFrom);
  }, [officers]);

  const openAddModal = () => {
    setModalMode('add');
    setHandoverSource(null);
    setOfficerForm({ name: '', email: '', unit: '3AB', role: 'cto' });
  };

  const openHandoverModal = (row) => {
    setModalMode('handover');
    setHandoverSource(row);
    setOfficerForm({
      name: '',
      email: '',
      unit: row.unit,
      role: row.primaryRole === 'suo' ? 'suo' : 'cto',
    });
  };

  const closeOfficerModal = () => {
    setModalMode(null);
    setHandoverSource(null);
  };

  const handleSubmitOfficer = async (e) => {
    e.preventDefault();
    setSavingOfficer(true);
    try {
      if (modalMode === 'handover' && handoverSource) {
        const res = await adminsApi.submitHandover(handoverSource._id, {
          name: officerForm.name.trim(),
          email: officerForm.email.trim(),
        });
        onNotice?.(res.emailSent === false ? 'error' : 'success', res.message);
      } else {
        const res = await adminsApi.createAdmin({
          name: officerForm.name.trim(),
          email: officerForm.email.trim(),
          unit: officerForm.unit,
          role: officerForm.role,
          permissions: DEFAULT_ADD_SERVICES,
        });
        onNotice?.(res.emailSent === false ? 'error' : 'success', res.message);
      }
      closeOfficerModal();
      loadData();
    } catch (err) {
      onNotice?.('error', err?.response?.data?.message || err.message || 'Operation failed.');
    } finally {
      setSavingOfficer(false);
    }
  };

  const openAccessModal = (row) => {
    setAccessTarget(row);
    setCheckedServices(Array.isArray(row.effectivePermissions) ? [...row.effectivePermissions] : []);
  };

  const toggleServiceKey = (key) => {
    setCheckedServices((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleAllServices = () => {
    if (checkedServices.length === PORTAL_SERVICES.length) {
      setCheckedServices([]);
    } else {
      setCheckedServices(PORTAL_SERVICES.map((s) => s.key));
    }
  };

  const handleSaveAccess = async () => {
    if (!accessTarget) return;
    setSavingAccess(true);
    try {
      const res = await adminsApi.updateAccess(accessTarget._id, checkedServices);
      onNotice?.('success', res.message || 'Service access updated.');
      setAccessTarget(null);
      loadData();
    } catch (err) {
      onNotice?.('error', err?.response?.data?.message || err.message || 'Could not update access.');
    } finally {
      setSavingAccess(false);
    }
  };

  const handleToggleHandover = async (row) => {
    setBusyId(row._id);
    try {
      const res = await adminsApi.setHandoverPermission(row._id, !row.handoverAllowed);
      onNotice?.('success', res.message);
      loadData();
    } catch (err) {
      onNotice?.('error', err?.response?.data?.message || err.message || 'Could not update handover permission.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (row) => {
    setBusyId(row._id);
    try {
      const nextStatus = row.status === 'suspended' ? 'active' : 'suspended';
      const res = await adminsApi.updateStatus(row._id, nextStatus);
      onNotice?.('success', res.message);
      loadData();
    } catch (err) {
      onNotice?.('error', err?.response?.data?.message || err.message || 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResendInvite = async (row) => {
    setBusyId(row._id);
    try {
      const res = await adminsApi.resendInvite(row._id);
      onNotice?.('success', res.message);
    } catch (err) {
      onNotice?.('error', err?.response?.data?.message || err.message || 'Could not resend invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancelHandover = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await adminsApi.cancelHandover(cancelTarget._id);
      onNotice?.('success', res.message);
      setCancelTarget(null);
      loadData();
    } catch (err) {
      onNotice?.('error', err?.response?.data?.message || err.message || 'Could not cancel pending handover.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="role-mgmt-wrap">
      {/* Header Row */}
      <div className="role-mgmt-header">
        <div>
          <h2 className="role-mgmt-title">Role Management</h2>
          <p className="role-mgmt-sub">
            {isLeadAdmin
              ? 'Manage officer accounts, service access, and controlled handover across 3 Assam Bn & 62 Assam Bn.'
              : 'View your allotted dashboard services. When Lead Admin enables handover on your row, a Handover button appears below.'}
          </p>
        </div>
        {isLeadAdmin && (
          <button type="button" className="btn-list-vendor" onClick={openAddModal}>
            + Add Officer
          </button>
        )}
      </div>

      {/* Main Flat Table */}
      <div className="vendor-table-card">
        <div className="table-card-top-header role-table-toolbar">
          <div>
            <h3 className="table-heading-title">
              {isLeadAdmin ? 'Officer Accounts' : 'My Account & Allotted Services'}
            </h3>
          </div>
          {isLeadAdmin && (
            <div className="role-filter-row">
              <select
                className="role-filter-select"
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                aria-label="Filter by Unit"
              >
                <option value="ALL">All Units</option>
                <option value="3AB">3 Assam Bn (3AB)</option>
                <option value="62AB">62 Assam Bn (62AB)</option>
              </select>
              <select
                className="role-filter-select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter by Role"
              >
                <option value="ALL">All Roles</option>
                <option value="cto">CTO</option>
                <option value="suo">SUO</option>
              </select>
            </div>
          )}
        </div>

        <div className="table-responsive">
          <table className="vendor-data-table role-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Unit</th>
                <th>Role</th>
                <th>Access</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center-empty">Loading officer records…</td>
                </tr>
              ) : filteredOfficers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center-empty">No officer records match the selected filter.</td>
                </tr>
              ) : (
                filteredOfficers.map((row) => {
                  const isSelf = String(row._id) === String(user?._id);
                  const isLeadRow = row.primaryRole === 'lead_admin';
                  const unitText = isLeadRow ? '3AB & 62AB' : row.unit;
                  const count = row.effectivePermissions?.length || 0;
                  const canEditAccess = isLeadAdmin && !isLeadRow;
                  const isPendingIncoming = row.status === 'pending' && Boolean(row.handedOverFrom);
                  const hasPendingOutgoing = Boolean(row.handedOverTo && row.handedOverTo.status === 'pending');
                  const busy = busyId === row._id;

                  const statusCls =
                    row.status === 'active'
                      ? 'status-active'
                      : row.status === 'pending'
                      ? 'status-pending'
                      : 'status-suspended';
                  const statusLabel =
                    row.status === 'active'
                      ? 'Active'
                      : row.status === 'pending'
                      ? 'Pending 1st Login'
                      : 'Suspended';

                  return (
                    <tr key={row._id}>
                      <td>
                        <div className="role-name-cell">{row.name}</div>
                        {isPendingIncoming && (
                          <div className="role-row-note">
                            Incoming handover from {row.handedOverFrom.name}
                          </div>
                        )}
                        {hasPendingOutgoing && (
                          <div className="role-row-note">
                            Handover pending to {row.handedOverTo.email}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="role-email-mono">{row.email}</span>
                      </td>
                      <td>
                        <span className="role-unit-chip">{unitText}</span>
                      </td>
                      <td className="role-label-cell">{ROLE_LABEL[row.primaryRole] || 'CTO'}</td>
                      <td>
                        <button
                          type="button"
                          className="role-access-link"
                          onClick={() => openAccessModal(row)}
                        >
                          {isLeadRow ? `All ${PORTAL_SERVICES.length} services` : `${count} / ${PORTAL_SERVICES.length} services`} · {canEditAccess ? 'Edit' : 'View'}
                        </button>
                      </td>
                      <td>
                        <span className={`status-pill ${statusCls}`}>{statusLabel}</span>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {isLeadAdmin ? (
                          isLeadRow || isSelf ? (
                            <span className="role-muted-note">Protected</span>
                          ) : (
                            <div className="role-action-group">
                              {isPendingIncoming ? (
                                <>
                                  <button
                                    type="button"
                                    className="role-btn-secondary"
                                    disabled={busy}
                                    onClick={() => handleResendInvite(row)}
                                  >
                                    Resend Invite
                                  </button>
                                  <button
                                    type="button"
                                    className="role-btn-danger"
                                    disabled={busy}
                                    onClick={() => setCancelTarget(row)}
                                  >
                                    Cancel Handover
                                  </button>
                                </>
                              ) : (
                                <>
                                  {row.status === 'pending' && (
                                    <button
                                      type="button"
                                      className="role-btn-secondary"
                                      disabled={busy}
                                      onClick={() => handleResendInvite(row)}
                                    >
                                      Resend Invite
                                    </button>
                                  )}
                                  {row.status !== 'suspended' && !hasPendingOutgoing && (
                                    <button
                                      type="button"
                                      className="role-toggle-wrap"
                                      disabled={busy}
                                      onClick={() => handleToggleHandover(row)}
                                      title="Enable handover button for this officer"
                                    >
                                      <span className={`role-toggle-track ${row.handoverAllowed ? 'on' : ''}`}>
                                        <span className="role-toggle-thumb" />
                                      </span>
                                      <span className={`role-toggle-text ${row.handoverAllowed ? 'on' : ''}`}>
                                        Allow Handover
                                      </span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className={row.status === 'suspended' ? 'role-btn-success' : 'role-btn-danger'}
                                    disabled={busy}
                                    onClick={() => handleToggleSuspend(row)}
                                  >
                                    {row.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                                  </button>
                                </>
                              )}
                            </div>
                          )
                        ) : hasPendingOutgoing ? (
                          <span className="role-muted-note">
                            Pending first login of {row.handedOverTo.email}
                          </span>
                        ) : row.handoverAllowed ? (
                          <button
                            type="button"
                            className="btn-list-vendor"
                            onClick={() => openHandoverModal(row)}
                          >
                            Handover
                          </button>
                        ) : (
                          <span className="role-muted-note">Contact Lead Admin to handover</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Handovers Summary (Option A) */}
      {isLeadAdmin && pendingHandovers.length > 0 && (
        <div className="role-pending-bar">
          {pendingHandovers.map((p) => (
            <div key={p._id} className="role-pending-item">
              <span>
                <strong>Pending handover ({p.unit} · {ROLE_LABEL[p.primaryRole]}):</strong>{' '}
                Invite sent to <strong>{p.name}</strong> (<code>{p.email}</code>).{' '}
                <strong>{p.handedOverFrom?.name}</strong> remains active until first login completes.
              </span>
              <button
                type="button"
                className="role-btn-danger"
                onClick={() => setCancelTarget(p)}
              >
                Cancel Handover
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Shared Add Officer / Handover Form */}
      {modalMode && (
        <div className="modal-backdrop" onClick={closeOfficerModal}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{modalMode === 'handover' ? 'Handover Appointment' : 'Add Officer'}</h3>
              <button type="button" className="btn-modal-close" onClick={closeOfficerModal}>✕</button>
            </div>
            <form onSubmit={handleSubmitOfficer} className="modal-form">
              {modalMode === 'handover' && handoverSource && (
                <div className="role-handover-note">
                  Handing over <strong>{handoverSource.name} ({handoverSource.unit} · {ROLE_LABEL[handoverSource.primaryRole]})</strong>.
                  Unit, Role, and allotted services are locked and inherited automatically.
                </div>
              )}
              <div className="form-group">
                <label>Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Anirban Das"
                  value={officerForm.name}
                  onChange={(e) => setOfficerForm({ ...officerForm, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Email *</label>
                <input
                  type="email"
                  required
                  placeholder="officer@aus.ac.in"
                  value={officerForm.email}
                  onChange={(e) => setOfficerForm({ ...officerForm, email: e.target.value })}
                />
              </div>
              <div className="role-form-grid-2">
                <div className="form-group">
                  <label>Unit * {modalMode === 'handover' && <span className="role-lock-tag">(Locked)</span>}</label>
                  <select
                    value={officerForm.unit}
                    disabled={modalMode === 'handover'}
                    onChange={(e) => setOfficerForm({ ...officerForm, unit: e.target.value })}
                  >
                    <option value="3AB">3 Assam Bn (3AB)</option>
                    <option value="62AB">62 Assam Bn (62AB)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Role * {modalMode === 'handover' && <span className="role-lock-tag">(Locked)</span>}</label>
                  <select
                    value={officerForm.role}
                    disabled={modalMode === 'handover'}
                    onChange={(e) => setOfficerForm({ ...officerForm, role: e.target.value })}
                  >
                    <option value="cto">CTO</option>
                    <option value="suo">SUO</option>
                  </select>
                </div>
              </div>
              <p className="form-hint-note">
                {modalMode === 'handover'
                  ? 'A random 10-character temporary password is emailed to the incoming officer and a receipt is sent to Lead Admin. Your account stays active until they sign in.'
                  : 'A random 10-character temporary password will be emailed via the SPOC sender. Use Access in the table row afterwards to adjust services.'}
              </p>
              <div className="role-modal-footer">
                <button type="button" className="btn btn-secondary" onClick={closeOfficerModal}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingOfficer}>
                  {savingOfficer
                    ? 'Sending…'
                    : modalMode === 'handover'
                    ? 'Send Handover Invite'
                    : 'Create & Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Service Access Checklist (7 Services) */}
      {accessTarget && (
        <div className="modal-backdrop" onClick={() => setAccessTarget(null)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>
                  {isLeadAdmin && accessTarget.primaryRole !== 'lead_admin'
                    ? 'Edit Service Access'
                    : 'Allotted Services (Read-Only)'}
                </h3>
                <div className="role-modal-sub">
                  {accessTarget.name} · {accessTarget.primaryRole === 'lead_admin' ? '3AB & 62AB' : accessTarget.unit} · {ROLE_LABEL[accessTarget.primaryRole]}
                </div>
              </div>
              <button type="button" className="btn-modal-close" onClick={() => setAccessTarget(null)}>✕</button>
            </div>
            <div className="role-access-body">
              {isLeadAdmin && accessTarget.primaryRole !== 'lead_admin' && (
                <div className="role-access-top-row">
                  <span>Choose dashboard services for this officer</span>
                  <button type="button" className="role-access-link" onClick={toggleAllServices}>
                    {checkedServices.length === PORTAL_SERVICES.length ? 'Clear All' : 'Select All'}
                  </button>
                </div>
              )}
              <div className="role-access-list">
                {PORTAL_SERVICES.map((svc) => {
                  const editable = isLeadAdmin && accessTarget.primaryRole !== 'lead_admin';
                  return (
                    <label key={svc.key} className={`role-access-item ${editable ? 'editable' : ''}`}>
                      <input
                        type="checkbox"
                        checked={checkedServices.includes(svc.key)}
                        disabled={!editable}
                        onChange={() => toggleServiceKey(svc.key)}
                      />
                      <div>
                        <div className="role-access-title">{svc.label}</div>
                        <div className="role-access-scope">{svc.scope}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="role-modal-footer role-modal-footer-padded">
              <button type="button" className="btn btn-secondary" onClick={() => setAccessTarget(null)}>
                Close
              </button>
              {isLeadAdmin && accessTarget.primaryRole !== 'lead_admin' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={savingAccess}
                  onClick={handleSaveAccess}
                >
                  {savingAccess ? 'Saving…' : 'Save Access'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Cancel Pending Handover */}
      {cancelTarget && (
        <div className="modal-backdrop" onClick={() => setCancelTarget(null)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Cancel Pending Handover</h3>
              <button type="button" className="btn-modal-close" onClick={() => setCancelTarget(null)}>✕</button>
            </div>
            <div className="role-confirm-body">
              Cancel the pending handover invite sent to <strong>{cancelTarget.email}</strong>?
              The outgoing officer account remains active and can submit a corrected handover once re-enabled.
            </div>
            <div className="role-modal-footer role-modal-footer-padded">
              <button type="button" className="btn btn-secondary" disabled={cancelling} onClick={() => setCancelTarget(null)}>
                Keep Pending
              </button>
              <button
                type="button"
                className="role-btn-danger-solid"
                disabled={cancelling}
                onClick={handleConfirmCancelHandover}
              >
                {cancelling ? 'Cancelling…' : 'Cancel Handover'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
