import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../shared/auth/AuthContext';
import { useUrlTab } from '../../shared/utils/navigation';
import vendorApi from '../../modules/vendor/services/vendorApi';
import Pagination from '../../components/Pagination/Pagination';
import { compressImage, COMPRESSION_PROFILES } from '../../shared/utils/mediaCompressor';
import { formatDateIST, formatDateTimeIST, getTodayISTIso } from '../../shared/utils/dateTime';
import RoleManagementTab from './RoleManagementTab';
import adminsApi from './adminsApi';
import './AdminVendorManagementView.css';

const PAGE_SIZE = 10;

const SUPPLIED_ITEMS_OPTIONS = [
  'Boiled Eggs, Bananas & Energy Drink (Standard Drill)',
  'Paneer Sandwiches, Fruits & Milk (Full Session)',
  'High-Protein Sprouted Grams, Eggs & Bananas',
  'Nutritious Snacks & Glucose Drink',
  'Special Event Mess Refreshment Pack',
];

export default function AdminVendorManagementView() {
  const { user, isLeadAdmin, isCTO, hasServiceAccess } = useAuth();
  const canVerifyOrDelete = isLeadAdmin || isCTO;
  const canViewVendors = isLeadAdmin || hasServiceAccess('vendors');

  const allowedTopTabs = useMemo(() => {
    const tabs = [];
    if (canViewVendors) tabs.push('vendors');
    tabs.push('officers');
    if (isLeadAdmin) tabs.push('audit');
    return tabs;
  }, [canViewVendors, isLeadAdmin]);

  const [rawTopTab, setTopTab] = useUrlTab(canViewVendors ? 'vendors' : 'officers', ['vendors', 'officers', 'audit']);
  const topTab = allowedTopTabs.includes(rawTopTab) ? rawTopTab : allowedTopTabs[0];
  const [subTableTab, setSubTableTab] = useState('directory'); // 'directory' | 'refreshment' | 'billing'

  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditPage, setAuditPage] = useState(1);

  const activeUnit = (() => {
    try {
      const stored = sessionStorage.getItem('aus_ncc_selected_unit');
      if (stored === '3AB' || stored === '62AB') return stored;
    } catch {
      // ignore
    }
    return user?.battalionContext || '3AB';
  })();

  const [vendors, setVendors] = useState([]);
  const [reports, setReports] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null); // { type, message }

  const [vendorPage, setVendorPage] = useState(1);
  const [reportPage, setReportPage] = useState(1);
  const [billingPage, setBillingPage] = useState(1);

  // Modal: Vendor Directory
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState(null);
  const [savingVendor, setSavingVendor] = useState(false);
  const [vendorForm, setVendorForm] = useState({
    shop: '',
    venue: '',
    vendor: '',
    contact: '',
    vendorStatus: 'backup',
  });

  // Modal: Add Refreshment Report
  const [showAddReportModal, setShowAddReportModal] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [reportForm, setReportForm] = useState({
    date: getTodayISTIso(),
    time: '09:15 AM',
    billAmount: '',
    suppliedItems: SUPPLIED_ITEMS_OPTIONS[0],
    billProofFile: null,
  });

  // Proof viewer & delete confirm modals
  const [previewProof, setPreviewProof] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: 'contact' | 'report', id, label }
  const [deleting, setDeleting] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(null);

  const showNotice = useCallback((type, message) => {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, rRes, pRes] = await Promise.all([
        vendorApi.adminListContacts(activeUnit),
        vendorApi.adminListReports(activeUnit),
        vendorApi.adminListPayments(activeUnit),
      ]);
      setVendors(Array.isArray(cRes?.data) ? cRes.data : []);
      setReports(Array.isArray(rRes?.data) ? rRes.data : []);
      setPayments(Array.isArray(pRes?.data) ? pRes.data : []);
    } catch (err) {
      showNotice('error', err?.response?.data?.message || err.message || 'Failed to load vendor records.');
    } finally {
      setLoading(false);
    }
  }, [activeUnit, showNotice]);

  useEffect(() => {
    if (topTab === 'vendors' && canViewVendors) loadAll();
  }, [topTab, canViewVendors, loadAll]);

  useEffect(() => {
    if (topTab !== 'audit' || !isLeadAdmin) return;
    let active = true;
    setAuditLoading(true);
    adminsApi
      .listAuditLogs()
      .then((res) => {
        if (active) setAuditLogs(Array.isArray(res?.data) ? res.data : []);
      })
      .catch((err) => {
        if (active) {
          showNotice('error', err?.response?.data?.message || err.message || 'Failed to load activity log.');
        }
      })
      .finally(() => {
        if (active) setAuditLoading(false);
      });
    return () => {
      active = false;
    };
  }, [topTab, isLeadAdmin, showNotice]);

  const pagedAuditLogs = useMemo(() => {
    const start = (auditPage - 1) * PAGE_SIZE;
    return auditLogs.slice(start, start + PAGE_SIZE);
  }, [auditLogs, auditPage]);

  // Summary metrics computed live from MongoDB records
  const totalBilled = useMemo(
    () => reports.reduce((acc, curr) => acc + (Number(curr.billAmount) || 0), 0),
    [reports]
  );
  const totalVerifiedPaid = useMemo(
    () => payments.filter((p) => p.verified).reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0),
    [payments]
  );
  const pendingDue = Math.max(0, totalBilled - totalVerifiedPaid);

  const pagedVendors = useMemo(() => {
    const start = (vendorPage - 1) * PAGE_SIZE;
    return vendors.slice(start, start + PAGE_SIZE);
  }, [vendors, vendorPage]);

  const pagedReports = useMemo(() => {
    const start = (reportPage - 1) * PAGE_SIZE;
    return reports.slice(start, start + PAGE_SIZE);
  }, [reports, reportPage]);

  const pagedPayments = useMemo(() => {
    const start = (billingPage - 1) * PAGE_SIZE;
    return payments.slice(start, start + PAGE_SIZE);
  }, [payments, billingPage]);

  // Vendor Directory handlers
  const handleOpenAddVendor = () => {
    setEditingVendorId(null);
    setVendorForm({ shop: '', venue: '', vendor: '', contact: '', vendorStatus: 'backup' });
    setShowVendorModal(true);
  };

  const handleOpenEditVendor = (v) => {
    setEditingVendorId(v._id);
    setVendorForm({
      shop: v.shopName || '',
      venue: v.venue || '',
      vendor: v.ownerName || '',
      contact: v.mobile || '',
      vendorStatus: v.vendorStatus === 'active' ? 'active' : 'backup',
    });
    setShowVendorModal(true);
  };

  const handleSaveVendor = async (e) => {
    e.preventDefault();
    if (!vendorForm.shop.trim()) return;
    setSavingVendor(true);
    try {
      const payload = {
        unit: activeUnit,
        shopName: vendorForm.shop.trim(),
        venue: vendorForm.venue.trim(),
        ownerName: vendorForm.vendor.trim(),
        mobile: vendorForm.contact.trim(),
        vendorStatus: vendorForm.vendorStatus,
      };
      if (editingVendorId) {
        await vendorApi.adminUpdateContact(editingVendorId, payload);
        showNotice('success', 'Vendor updated.');
      } else {
        await vendorApi.adminCreateContact(payload);
        showNotice('success', 'Vendor added to directory.');
      }
      setShowVendorModal(false);
      loadAll();
    } catch (err) {
      showNotice('error', err?.response?.data?.message || err.message || 'Could not save vendor.');
    } finally {
      setSavingVendor(false);
    }
  };

  // Refreshment Report handler (compresses & uploads to R2 / dev Data URI)
  const handleSaveReport = async (e) => {
    e.preventDefault();
    if (!reportForm.billAmount) return;
    setSavingReport(true);
    try {
      const fd = new FormData();
      fd.append('unit', activeUnit);
      fd.append('date', reportForm.date);
      fd.append('time', reportForm.time || '09:15 AM');
      fd.append('billAmount', String(Number(reportForm.billAmount)));
      fd.append('suppliedItems', reportForm.suppliedItems);

      if (reportForm.billProofFile) {
        const compressed = await compressImage(reportForm.billProofFile, COMPRESSION_PROFILES.DOCUMENT_SCAN);
        fd.append('billProof', compressed);
      }

      await vendorApi.adminCreateReport(fd);
      showNotice('success', 'Refreshment report saved and synced to Vendor Portal.');
      setShowAddReportModal(false);
      setReportForm({
        date: getTodayISTIso(),
        time: '09:15 AM',
        billAmount: '',
        suppliedItems: SUPPLIED_ITEMS_OPTIONS[0],
        billProofFile: null,
      });
      loadAll();
    } catch (err) {
      showNotice('error', err?.response?.data?.message || err.message || 'Could not save refreshment report.');
    } finally {
      setSavingReport(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'contact') {
        await vendorApi.adminDeleteContact(deleteTarget.id, activeUnit);
        showNotice('success', 'Vendor removed.');
      } else {
        await vendorApi.adminDeleteReport(deleteTarget.id, activeUnit);
        showNotice('success', 'Refreshment report deleted.');
      }
      setDeleteTarget(null);
      loadAll();
    } catch (err) {
      showNotice('error', err?.response?.data?.message || err.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleVerifyPayment = async (p) => {
    const key = `${p.vendorId}-${p._id}`;
    setVerifyingKey(key);
    try {
      await vendorApi.adminVerifyPayment(p.vendorId, p._id, !p.verified);
      showNotice('success', !p.verified ? 'Payment marked as verified.' : 'Payment reset to pending.');
      loadAll();
    } catch (err) {
      showNotice('error', err?.response?.data?.message || err.message || 'Could not update payment status.');
    } finally {
      setVerifyingKey(null);
    }
  };

  return (
    <div className="admin-vendor-management">
      {/* Top Level System Administration Sub-Navigation Tabs */}
      <div className="sys-admin-nav-bar">
        <div className="sys-admin-tabs">
          {canViewVendors && (
            <button
              type="button"
              className={`sys-tab-btn ${topTab === 'vendors' ? 'active' : ''}`}
              onClick={() => setTopTab('vendors')}
            >
              Vendors &amp; Supply
            </button>
          )}
          <button
            type="button"
            className={`sys-tab-btn ${topTab === 'officers' ? 'active' : ''}`}
            onClick={() => setTopTab('officers')}
          >
            Role Management
          </button>
          {isLeadAdmin && (
            <button
              type="button"
              className={`sys-tab-btn ${topTab === 'audit' ? 'active' : ''}`}
              onClick={() => setTopTab('audit')}
            >
              Activity Log
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 8,
            fontSize: '0.84rem',
            fontWeight: 600,
            color: banner.type === 'error' ? '#991b1b' : '#166534',
            background: banner.type === 'error' ? '#fee2e2' : '#dcfce7',
            border: `1px solid ${banner.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
          }}
        >
          {banner.message}
        </div>
      )}

      {topTab === 'vendors' && (
        <div className="vendor-tab-content">
          {/* Section 1: Demography & Summary Deck */}
          <div className="vendor-top-grid">
            <div className="vendor-demography-card">
              <h1 className="vendor-demography-title">Vendor &amp; Supply Management</h1>
              <p className="vendor-demography-subtext">
                Maintain backup canteen contacts, publish live refreshment reports for the Vendor Portal,
                and verify unit payment credits for {activeUnit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC'}.
              </p>

              <div className="vendor-section-tabs">
                <button
                  type="button"
                  className={`section-tab-btn ${subTableTab === 'directory' ? 'active' : ''}`}
                  onClick={() => setSubTableTab('directory')}
                >
                  Vendor Directory
                </button>
                <button
                  type="button"
                  className={`section-tab-btn ${subTableTab === 'refreshment' ? 'active' : ''}`}
                  onClick={() => setSubTableTab('refreshment')}
                >
                  Refreshment Reports
                </button>
                <button
                  type="button"
                  className={`section-tab-btn ${subTableTab === 'billing' ? 'active' : ''}`}
                  onClick={() => setSubTableTab('billing')}
                >
                  Billing Reports
                </button>
              </div>
            </div>

            <div className="vendor-summary-deck-card">
              <div className="summary-deck-header">
                <h3>Quarterly Unit Fund Reconciliation</h3>
              </div>
              <div className="vendor-summary-grid">
                <div className="summary-metric-box">
                  <span className="metric-lbl">Total Refreshment Billed</span>
                  <span className="metric-val">₹{totalBilled.toLocaleString('en-IN')}</span>
                  <span className="metric-sub">Accumulated Reports</span>
                </div>
                <div className="summary-metric-box">
                  <span className="metric-lbl">Verified Paid</span>
                  <span className="metric-val text-success">₹{totalVerifiedPaid.toLocaleString('en-IN')}</span>
                  <span className="metric-sub">Confirmed Transfers</span>
                </div>
                <div className="summary-metric-box highlight-due">
                  <span className="metric-lbl">Current Outstanding Due</span>
                  <span className="metric-val text-amber">₹{pendingDue.toLocaleString('en-IN')}</span>
                  <span className="metric-sub">Billed minus Verified</span>
                </div>
                <div className="summary-metric-box">
                  <span className="metric-lbl">Listed Vendors</span>
                  <span className="metric-val">{vendors.length}</span>
                  <span className="metric-sub">Active &amp; Backup</span>
                </div>
              </div>
            </div>
          </div>

          {/* Table 1: Vendor Directory */}
          {subTableTab === 'directory' && (
            <div className="vendor-table-card">
              <div className="table-card-top-header">
                <h3 className="table-heading-title">Vendor Directory</h3>
                <button type="button" className="btn-list-vendor" onClick={handleOpenAddVendor}>
                  + List Vendor
                </button>
              </div>

              <div className="table-responsive">
                <table className="vendor-data-table">
                  <thead>
                    <tr>
                      <th>Shop Name</th>
                      <th>Shop Venue</th>
                      <th>Vendor Name</th>
                      <th>Contact No.</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan="6" className="text-center-empty">Loading vendors…</td></tr>
                    ) : pagedVendors.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="text-center-empty">
                          No vendors listed yet. Click &quot;+ List Vendor&quot; to add one.
                        </td>
                      </tr>
                    ) : (
                      pagedVendors.map((vendor) => (
                        <tr key={vendor._id}>
                          <td><strong>{vendor.shopName}</strong></td>
                          <td>{vendor.venue || '—'}</td>
                          <td>{vendor.ownerName || '—'}</td>
                          <td>
                            {vendor.mobile
                              ? <span className="phone-code-pill">{vendor.mobile}</span>
                              : '—'}
                          </td>
                          <td>
                            <span className={`status-pill ${vendor.vendorStatus === 'active' ? 'status-active' : 'status-pending'}`}>
                              {vendor.vendorStatus === 'active' ? 'Active' : 'Backup'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div className="action-icons-row">
                              <button
                                type="button"
                                className="icon-action-btn btn-edit"
                                title="Edit Vendor Details"
                                onClick={() => handleOpenEditVendor(vendor)}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                </svg>
                              </button>
                              {canVerifyOrDelete && (
                                <button
                                  type="button"
                                  className="icon-action-btn btn-delete"
                                  title="Delete Vendor"
                                  onClick={() => setDeleteTarget({ kind: 'contact', id: vendor._id, label: vendor.shopName })}
                                >
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="3 6 5 6 21 6"></polyline>
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                  </svg>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={vendorPage}
                totalItems={vendors.length}
                pageSize={PAGE_SIZE}
                onPageChange={setVendorPage}
              />
            </div>
          )}

          {/* Table 2: Refreshment Reports */}
          {subTableTab === 'refreshment' && (
            <div className="vendor-table-card">
              <div className="table-card-top-header">
                <h3 className="table-heading-title">Refreshment Reports</h3>
                <button
                  type="button"
                  className="btn-list-vendor"
                  onClick={() => setShowAddReportModal(true)}
                >
                  + Add Report
                </button>
              </div>

              <div className="table-responsive">
                <table className="vendor-data-table">
                  <thead>
                    <tr>
                      <th>S.No</th>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Bill Amt.</th>
                      <th>Supplied Items</th>
                      <th style={{ textAlign: 'center' }}>Bill Proof</th>
                      {canVerifyOrDelete && <th style={{ textAlign: 'center' }}>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={canVerifyOrDelete ? 7 : 6} className="text-center-empty">Loading reports…</td></tr>
                    ) : pagedReports.length === 0 ? (
                      <tr>
                        <td colSpan={canVerifyOrDelete ? 7 : 6} className="text-center-empty">
                          No refreshment reports recorded yet. Click &quot;+ Add Report&quot; to log one.
                        </td>
                      </tr>
                    ) : (
                      pagedReports.map((report, idx) => (
                        <tr key={report._id}>
                          <td className="sno-cell">{(reportPage - 1) * PAGE_SIZE + idx + 1}</td>
                          <td><strong>{formatDateIST(report.date)}</strong></td>
                          <td className="session-cell">{report.time || '—'}</td>
                          <td>
                            <strong className="bill-amount-text">₹{Number(report.billAmount || 0).toLocaleString('en-IN')}</strong>
                          </td>
                          <td className="items-summary-cell">{report.suppliedItems}</td>
                          <td style={{ textAlign: 'center' }}>
                            <div className="proof-action-cell">
                              {report.billProofUrl ? (
                                <button
                                  type="button"
                                  className="icon-action-btn btn-view-proof"
                                  title="View Bill Receipt Proof"
                                  onClick={() => setPreviewProof({ img: report.billProofUrl, title: `Bill Proof - ${formatDateIST(report.date)} (${report.time || ''})` })}
                                >
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                    <circle cx="12" cy="12" r="3"></circle>
                                  </svg>
                                </button>
                              ) : (
                                <span className="no-proof-text">Not Uploaded</span>
                              )}
                            </div>
                          </td>
                          {canVerifyOrDelete && (
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="icon-action-btn btn-delete"
                                title="Delete Report"
                                onClick={() => setDeleteTarget({ kind: 'report', id: report._id, label: `₹${report.billAmount} (${formatDateIST(report.date)})` })}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={reportPage}
                totalItems={reports.length}
                pageSize={PAGE_SIZE}
                onPageChange={setReportPage}
              />
            </div>
          )}

          {/* Table 3: Billing Reports (Live Vendor-Submitted Payments + Verify toggle) */}
          {subTableTab === 'billing' && (
            <div className="vendor-table-card">
              <div className="table-card-top-header">
                <h3 className="table-heading-title">Billing Reports</h3>
              </div>

              <div className="table-responsive">
                <table className="vendor-data-table">
                  <thead>
                    <tr>
                      <th>S.No</th>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Vendor</th>
                      <th>Bill Amount</th>
                      <th>UTR No.</th>
                      <th>Status</th>
                      {canVerifyOrDelete && <th style={{ textAlign: 'center' }}>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={canVerifyOrDelete ? 8 : 7} className="text-center-empty">Loading billing reports…</td></tr>
                    ) : pagedPayments.length === 0 ? (
                      <tr>
                        <td colSpan={canVerifyOrDelete ? 8 : 7} className="text-center-empty">
                          No vendor payment updates submitted yet.
                        </td>
                      </tr>
                    ) : (
                      pagedPayments.map((p, idx) => {
                        const rowKey = `${p.vendorId}-${p._id}`;
                        const busy = verifyingKey === rowKey;
                        return (
                          <tr key={rowKey}>
                            <td className="sno-cell">{(billingPage - 1) * PAGE_SIZE + idx + 1}</td>
                            <td><strong>{formatDateIST(p.date, p.date)}</strong></td>
                            <td className="session-cell">{p.time || '—'}</td>
                            <td>
                              <div>{p.canteen || p.vendorName}</div>
                            </td>
                            <td>
                              <strong className="bill-amount-text">₹{Number(p.amount || 0).toLocaleString('en-IN')}</strong>
                            </td>
                            <td>
                              <code className="utr-code-pill">{p.reference}</code>
                            </td>
                            <td>
                              <span className={`status-pill ${p.verified ? 'status-active' : 'status-pending'}`}>
                                {p.verified ? 'Verified' : 'Pending'}
                              </span>
                            </td>
                            {canVerifyOrDelete && (
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleToggleVerifyPayment(p)}
                                  style={{
                                    padding: '4px 10px',
                                    fontSize: '0.76rem',
                                    fontWeight: 600,
                                    borderRadius: 6,
                                    border: '1px solid #cbd5e1',
                                    background: p.verified ? '#f8fafc' : '#1a237e',
                                    color: p.verified ? '#475569' : '#ffffff',
                                    cursor: 'pointer',
                                  }}
                                >
                                  {busy ? '…' : p.verified ? 'Undo' : 'Verify'}
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={billingPage}
                totalItems={payments.length}
                pageSize={PAGE_SIZE}
                onPageChange={setBillingPage}
              />
            </div>
          )}
        </div>
      )}

      {topTab === 'officers' && <RoleManagementTab onNotice={showNotice} />}

      {topTab === 'audit' && isLeadAdmin && (
        <div className="vendor-table-card">
          <div className="table-card-top-header">
            <h3 className="table-heading-title">Activity Log</h3>
            <span className="role-mode-badge">Latest 100 Entries</span>
          </div>
          <div className="table-responsive">
            <table className="vendor-data-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Action</th>
                  <th>Unit</th>
                  <th>Actor</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLoading ? (
                  <tr>
                    <td colSpan={5} className="text-center-empty">Loading activity log…</td>
                  </tr>
                ) : pagedAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center-empty">No activity entries recorded yet.</td>
                  </tr>
                ) : (
                  pagedAuditLogs.map((log) => (
                    <tr key={log._id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDateTimeIST(log.changedAt)}</td>
                      <td>
                        <code className="utr-code-pill">{log.action}</code>
                      </td>
                      <td>{log.unit || '—'}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{log.actorName || 'System'}</div>
                        {log.actorEmail && (
                          <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{log.actorEmail}</div>
                        )}
                      </td>
                      <td style={{ fontSize: '0.8rem', color: '#475569' }}>
                        {log.metadata?.incomingEmail
                          ? `${log.metadata.outgoingEmail || ''} → ${log.metadata.incomingEmail}`
                          : log.after?.email || log.metadata?.cancelledEmail || log.metadata?.email || log.entity || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={auditPage}
            totalItems={auditLogs.length}
            pageSize={PAGE_SIZE}
            onPageChange={setAuditPage}
          />
        </div>
      )}

      {/* Modal: List / Edit Vendor */}
      {showVendorModal && (
        <div className="modal-backdrop" onClick={() => setShowVendorModal(false)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingVendorId ? 'Edit Vendor' : 'List Vendor'}</h3>
              <button type="button" className="btn-modal-close" onClick={() => setShowVendorModal(false)}>✕</button>
            </div>
            <form onSubmit={handleSaveVendor} className="modal-form">
              <div className="form-group">
                <label>Shop *</label>
                <input
                  type="text"
                  required
                  placeholder="Shop or firm name"
                  value={vendorForm.shop}
                  onChange={(e) => setVendorForm({ ...vendorForm, shop: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Shop Venue</label>
                <input
                  type="text"
                  placeholder="Shop or canteen location"
                  value={vendorForm.venue}
                  onChange={(e) => setVendorForm({ ...vendorForm, venue: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Vendor</label>
                <input
                  type="text"
                  placeholder="Proprietor or in-charge name"
                  value={vendorForm.vendor}
                  onChange={(e) => setVendorForm({ ...vendorForm, vendor: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Contact</label>
                <input
                  type="tel"
                  placeholder="Phone number"
                  value={vendorForm.contact}
                  onChange={(e) => setVendorForm({ ...vendorForm, contact: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Status</label>
                <select
                  value={vendorForm.vendorStatus}
                  onChange={(e) => setVendorForm({ ...vendorForm, vendorStatus: e.target.value })}
                >
                  <option value="active">Active</option>
                  <option value="backup">Backup</option>
                </select>
              </div>
              <div className="modal-actions-center">
                <button type="submit" className="btn btn-primary btn-modal-save" disabled={savingVendor}>
                  {savingVendor ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Refreshment Report */}
      {showAddReportModal && (
        <div className="modal-backdrop" onClick={() => setShowAddReportModal(false)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add Refreshment Report</h3>
              <button type="button" className="btn-modal-close" onClick={() => setShowAddReportModal(false)}>✕</button>
            </div>
            <form onSubmit={handleSaveReport} className="modal-form">
              <div className="form-group">
                <label>Date *</label>
                <input
                  type="date"
                  required
                  value={reportForm.date}
                  onChange={(e) => setReportForm({ ...reportForm, date: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Time (Collected from Vendor) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 09:15 AM"
                  value={reportForm.time}
                  onChange={(e) => setReportForm({ ...reportForm, time: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Bill Amount (₹) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="Total amount in Rupees"
                  value={reportForm.billAmount}
                  onChange={(e) => setReportForm({ ...reportForm, billAmount: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Supplied Item *</label>
                <select
                  value={reportForm.suppliedItems}
                  onChange={(e) => setReportForm({ ...reportForm, suppliedItems: e.target.value })}
                >
                  {SUPPLIED_ITEMS_OPTIONS.map((item, idx) => (
                    <option key={idx} value={item}>{item}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Bill Proof (Auto-compressed Image)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setReportForm({ ...reportForm, billProofFile: e.target.files?.[0] || null })}
                />
                <span className="form-hint-note">Uploaded securely after in-browser compression.</span>
              </div>
              <div className="modal-actions-center">
                <button type="submit" className="btn btn-primary btn-modal-save" disabled={savingReport}>
                  {savingReport ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: View Bill Proof */}
      {previewProof && (
        <div className="modal-backdrop" onClick={() => setPreviewProof(null)}>
          <div className="modal-dialog-card modal-proof-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{previewProof.title}</h3>
              <button type="button" className="btn-modal-close" onClick={() => setPreviewProof(null)}>✕</button>
            </div>
            <div className="modal-proof-body">
              <img src={previewProof.img} alt="Bill Proof Preview" className="proof-img-full" />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete */}
      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Confirm Delete</h3>
              <button type="button" className="btn-modal-close" onClick={() => setDeleteTarget(null)}>✕</button>
            </div>
            <div style={{ padding: '18px 22px', fontSize: '0.9rem', color: '#334155' }}>
              Remove <strong>{deleteTarget.label}</strong>? This action cannot be undone.
            </div>
            <div style={{ padding: '12px 22px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
