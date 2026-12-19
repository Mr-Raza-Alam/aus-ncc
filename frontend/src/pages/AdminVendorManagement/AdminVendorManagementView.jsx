import { useState } from 'react';
import { useAuth } from '../../shared/auth/AuthContext';
import { useUrlTab } from '../../shared/utils/navigation';
import { compressImage, COMPRESSION_PROFILES } from '../../shared/utils/mediaCompressor';
import './AdminVendorManagementView.css';

// Initial vendor master records scoped by unit
const INITIAL_VENDORS = [
  {
    id: 'VEND-3AB-01',
    unit: '3AB',
    shopName: 'Annapurna Hotel & Refreshments',
    venue: 'AU Main Gate Commercial Complex',
    ownerName: 'Rameshwar Nath',
    mobile: '+91 94350 11223',
  },
  {
    id: 'VEND-62AB-01',
    unit: '62AB',
    shopName: 'Maa Kali Canteen & Bakery',
    venue: 'Near Sports Complex Ground',
    ownerName: 'Debabrata Das',
    mobile: '+91 98640 44556',
  },
];

// Initial Refreshment & Billing Ledger records
const INITIAL_REPORTS = [
  {
    id: 'REF-101',
    unit: '3AB',
    date: '21 Nov 2026',
    time: '09:15 AM',
    billAmount: 1332,
    suppliedItems: 'Boiled Eggs, Bananas & Energy Drink (Standard Drill)',
    billProof: '/glimpses/ncc_pic12.jpeg',
    creditStatus: 'Pending',
    utrNo: '—',
  },
  {
    id: 'REF-102',
    unit: '3AB',
    date: '14 Nov 2026',
    time: '09:10 AM',
    billAmount: 1368,
    suppliedItems: 'Paneer Sandwiches, Fruits & Milk (Full Session)',
    billProof: '/glimpses/ncc_pic11.jpeg',
    creditStatus: 'Pending',
    utrNo: '—',
  },
  {
    id: 'REF-103',
    unit: '3AB',
    date: '07 Nov 2026',
    time: '09:20 AM',
    billAmount: 1296,
    suppliedItems: 'High-Protein Sprouted Grams, Eggs & Bananas',
    billProof: '/glimpses/ncc_pic1.jpeg',
    creditStatus: 'Paid',
    utrNo: 'SBI92837410294',
  },
  {
    id: 'REF-201',
    unit: '62AB',
    date: '21 Nov 2026',
    time: '09:25 AM',
    billAmount: 936,
    suppliedItems: 'Boiled Eggs, Bananas & Energy Drink (Standard Drill)',
    billProof: '/glimpses/ncc_pic7.jpeg',
    creditStatus: 'Pending',
    utrNo: '—',
  },
  {
    id: 'REF-202',
    unit: '62AB',
    date: '14 Nov 2026',
    time: '09:15 AM',
    billAmount: 900,
    suppliedItems: 'High-Protein Sprouted Grams, Eggs & Bananas',
    billProof: '/glimpses/ncc_pic9.jpeg',
    creditStatus: 'Paid',
    utrNo: 'PNB81726354192',
  },
];

// Refreshment items dropdown menu
const SUPPLIED_ITEMS_OPTIONS = [
  'Boiled Eggs, Bananas & Energy Drink (Standard Drill)',
  'Paneer Sandwiches, Fruits & Milk (Full Session)',
  'High-Protein Sprouted Grams, Eggs & Bananas',
  'Nutritious Snacks & Glucose Drink',
  'Special Event Mess Refreshment Pack',
];

export default function AdminVendorManagementView() {
  const { user } = useAuth();
  const [topTab, setTopTab] = useUrlTab('vendors', ['vendors', 'officers', 'audit']);
  const [subTableTab, setSubTableTab] = useState('directory'); // 'directory' | 'refreshment' | 'billing'

  // Unit context
  const activeUnit = (() => {
    try {
      const stored = sessionStorage.getItem('aus_ncc_selected_unit');
      if (stored === '3AB' || stored === '62AB') return stored;
    } catch {
      // ignore
    }
    return user?.battalionContext || '3AB';
  })();

  const [vendors, setVendors] = useState(INITIAL_VENDORS);
  const [reports, setReports] = useState(INITIAL_REPORTS);

  // Modal: Vendor Directory
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState(null);
  const [vendorForm, setVendorForm] = useState({
    shop: '',
    venue: '',
    vendor: '',
    contact: '',
  });

  // Modal: Add Refreshment Report
  const [showAddReportModal, setShowAddReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: '09:15 AM',
    billAmount: '',
    suppliedItems: SUPPLIED_ITEMS_OPTIONS[0],
    billProofFile: null,
  });

  // Proof viewer modal
  const [previewProof, setPreviewProof] = useState(null);

  // Scoped lists
  const scopedVendors = vendors.filter((v) => v.unit === activeUnit);
  const scopedReports = reports.filter((r) => r.unit === activeUnit);

  // Summary Metrics
  const totalBilled = scopedReports.reduce((acc, curr) => acc + curr.billAmount, 0);
  const totalPaid = scopedReports
    .filter((r) => r.creditStatus === 'Paid')
    .reduce((acc, curr) => acc + curr.billAmount, 0);
  const pendingDue = totalBilled - totalPaid;

  // Vendor Directory Handlers
  const handleOpenAddVendor = () => {
    setEditingVendorId(null);
    setVendorForm({ shop: '', venue: '', vendor: '', contact: '' });
    setShowVendorModal(true);
  };

  const handleOpenEditVendor = (v) => {
    setEditingVendorId(v.id);
    setVendorForm({
      shop: v.shopName,
      venue: v.venue,
      vendor: v.ownerName,
      contact: v.mobile,
    });
    setShowVendorModal(true);
  };

  const handleDeleteVendor = (id) => {
    if (window.confirm('Are you sure you want to delete this vendor record?')) {
      setVendors((prev) => prev.filter((v) => v.id !== id));
    }
  };

  const handleSaveVendor = (e) => {
    e.preventDefault();
    if (!vendorForm.shop.trim()) return;

    if (editingVendorId) {
      setVendors((prev) =>
        prev.map((v) =>
          v.id === editingVendorId
            ? {
                ...v,
                shopName: vendorForm.shop,
                venue: vendorForm.venue || 'AU Commercial Complex',
                ownerName: vendorForm.vendor,
                mobile: vendorForm.contact,
              }
            : v
        )
      );
    } else {
      const newEntry = {
        id: `VEND-${activeUnit}-${Date.now()}`,
        unit: activeUnit,
        shopName: vendorForm.shop,
        venue: vendorForm.venue || 'AU Commercial Complex',
        ownerName: vendorForm.vendor || 'Proprietor',
        mobile: vendorForm.contact || '',
      };
      setVendors((prev) => [newEntry, ...prev]);
    }
    setShowVendorModal(false);
  };

  // Add Refreshment Report Handler (with in-browser compression)
  const handleSaveReport = async (e) => {
    e.preventDefault();
    if (!reportForm.billAmount) return;

    let compressedProofUrl = null;
    if (reportForm.billProofFile) {
      try {
        const compressed = await compressImage(reportForm.billProofFile, COMPRESSION_PROFILES.DOCUMENT_SCAN);
        compressedProofUrl = URL.createObjectURL(compressed);
      } catch (err) {
        console.error('Failed to compress bill proof:', err);
      }
    }

    const newReport = {
      id: `REF-${Date.now()}`,
      unit: activeUnit,
      date: reportForm.date,
      time: reportForm.time || '09:15 AM',
      billAmount: Number(reportForm.billAmount),
      suppliedItems: reportForm.suppliedItems,
      billProof: compressedProofUrl,
      creditStatus: 'Pending',
      utrNo: '—',
    };

    setReports((prev) => [newReport, ...prev]);
    setShowAddReportModal(false);
    setReportForm({
      date: new Date().toISOString().split('T')[0],
      time: '09:15 AM',
      billAmount: '',
      suppliedItems: SUPPLIED_ITEMS_OPTIONS[0],
      billProofFile: null,
    });
  };

  return (
    <div className="admin-vendor-management">
      {/* ── Top Level System Administration Sub-Navigation Tabs ── */}
      <div className="sys-admin-nav-bar">
        <div className="sys-admin-tabs">
          <button
            type="button"
            className={`sys-tab-btn ${topTab === 'vendors' ? 'active' : ''}`}
            onClick={() => setTopTab('vendors')}
          >
            Vendors &amp; Supply Ledger
          </button>
          <button
            type="button"
            className={`sys-tab-btn ${topTab === 'officers' ? 'active' : ''}`}
            onClick={() => setTopTab('officers')}
          >
            Officer Accounts &amp; RBAC
          </button>
          <button
            type="button"
            className={`sys-tab-btn ${topTab === 'audit' ? 'active' : ''}`}
            onClick={() => setTopTab('audit')}
          >
            Security Audit Trail
          </button>
        </div>
      </div>

      {topTab === 'vendors' && (
        <div className="vendor-tab-content">
          {/* ── Section 1: Demography & Summary Deck ────────────────── */}
          <div className="vendor-top-grid">
            {/* Left Card: Title, Description & 3 Table Switcher Tabs */}
            <div className="vendor-demography-card">
              <h1 className="vendor-demography-title">Vendor &amp; Supply Management</h1>
              <p className="vendor-demography-subtext">
                Manage catering establishments, view session refreshment distribution invoices, 
                and audit quarterly fund credits for {activeUnit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC'}.
              </p>

              {/* 3 Sub-table Switcher Tabs */}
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

            {/* Right Card: Summary Metrics Deck */}
            <div className="vendor-summary-deck-card">
              <div className="summary-deck-header">
                <h3>Quarterly Unit Fund Reconciliation</h3>
              </div>
              <div className="vendor-summary-grid">
                <div className="summary-metric-box">
                  <span className="metric-lbl">Total Refreshment Billed</span>
                  <span className="metric-val">₹{totalBilled.toLocaleString('en-IN')}</span>
                  <span className="metric-sub">Accumulated Weekly Bills</span>
                </div>
                <div className="summary-metric-box">
                  <span className="metric-lbl">Disbursed by Unit</span>
                  <span className="metric-val text-success">₹{totalPaid.toLocaleString('en-IN')}</span>
                  <span className="metric-sub">Direct Bank Transfers</span>
                </div>
                <div className="summary-metric-box highlight-due">
                  <span className="metric-lbl">Current Outstanding Due</span>
                  <span className="metric-val text-amber">₹{pendingDue.toLocaleString('en-IN')}</span>
                  <span className="metric-sub">Pending Next Disbursement</span>
                </div>
                <div className="summary-metric-box">
                  <span className="metric-lbl">Listed Vendors</span>
                  <span className="metric-val">{scopedVendors.length}</span>
                  <span className="metric-sub">Assigned to Battalion</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Section 2: Tab-Switched Tables ───────────────────────── */}
          
          {/* Table 1: Vendor Directory (Venue -> Shop Venue) */}
          {subTableTab === 'directory' && (
            <div className="vendor-table-card">
              <div className="table-card-top-header">
                <div>
                  <h3 className="table-heading-title">Vendor Directory</h3>
                </div>
                <button
                  type="button"
                  className="btn-list-vendor"
                  onClick={handleOpenAddVendor}
                >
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
                      <th style={{ textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scopedVendors.map((vendor) => (
                      <tr key={vendor.id}>
                        <td><strong>{vendor.shopName}</strong></td>
                        <td>{vendor.venue}</td>
                        <td>{vendor.ownerName}</td>
                        <td>
                          <span className="phone-code-pill">{vendor.mobile}</span>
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
                            <button
                              type="button"
                              className="icon-action-btn btn-delete"
                              title="Delete Vendor"
                              onClick={() => handleDeleteVendor(vendor.id)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {scopedVendors.length === 0 && (
                      <tr>
                        <td colSpan="5" className="text-center-empty">
                          No vendors listed yet. Click "+ List Vendor" to add one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Table 2: Refreshment Reports (With + Add Report) */}
          {subTableTab === 'refreshment' && (
            <div className="vendor-table-card">
              <div className="table-card-top-header">
                <div>
                  <h3 className="table-heading-title">Refreshment Reports</h3>
                </div>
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
                    </tr>
                  </thead>
                  <tbody>
                    {scopedReports.map((report, idx) => (
                      <tr key={report.id}>
                        <td className="sno-cell">{idx + 1}</td>
                        <td><strong>{report.date}</strong></td>
                        <td className="session-cell">{report.time}</td>
                        <td>
                          <strong className="bill-amount-text">₹{report.billAmount.toLocaleString('en-IN')}</strong>
                        </td>
                        <td className="items-summary-cell">{report.suppliedItems}</td>
                        <td style={{ textAlign: 'center' }}>
                          <div className="proof-action-cell">
                            {report.billProof ? (
                              <button
                                type="button"
                                className="icon-action-btn btn-view-proof"
                                title="View Bill Receipt Proof"
                                onClick={() => setPreviewProof({ img: report.billProof, title: `Bill Proof - ${report.date} (${report.time})` })}
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                  <circle cx="12" cy="12" r="3"></circle>
                                </svg>
                              </button>
                            ) : (
                              <span className="no-proof-text">Pending Upload</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {scopedReports.length === 0 && (
                      <tr>
                        <td colSpan="6" className="text-center-empty">
                          No refreshment reports recorded yet. Click "+ Add Report" to log one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Table 3: Billing Reports (Includes UTR No. column) */}
          {subTableTab === 'billing' && (
            <div className="vendor-table-card">
              <div className="table-card-top-header">
                <div>
                  <h3 className="table-heading-title">Billing Reports</h3>
                </div>
              </div>

              <div className="table-responsive">
                <table className="vendor-data-table">
                  <thead>
                    <tr>
                      <th>S.No</th>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Bill Amount</th>
                      <th>UTR No.</th>
                      <th>Credit Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scopedReports.map((report, idx) => (
                      <tr key={report.id}>
                        <td className="sno-cell">{idx + 1}</td>
                        <td><strong>{report.date}</strong></td>
                        <td className="session-cell">{report.time}</td>
                        <td>
                          <strong className="bill-amount-text">₹{report.billAmount.toLocaleString('en-IN')}</strong>
                        </td>
                        <td>
                          <code className="utr-code-pill">{report.utrNo}</code>
                        </td>
                        <td>
                          <span className={`status-pill ${report.creditStatus === 'Paid' ? 'status-active' : 'status-pending'}`}>
                            {report.creditStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {scopedReports.length === 0 && (
                      <tr>
                        <td colSpan="6" className="text-center-empty">
                          No billing reports available yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {topTab === 'officers' && (
        <div className="placeholder-subtab-box">
          <h3>Officer Accounts &amp; Role-Based Access Control (RBAC)</h3>
          <p>
            System Administrator console for provisioning Caretaker Officers (CTO), Assistant ANOs, 
            and Unit Admin access credentials across 3 Assam Bn NCC and 62 Assam Bn NCC.
          </p>
          <span className="badge-phase">Configured • Active System Service</span>
        </div>
      )}

      {topTab === 'audit' && (
        <div className="placeholder-subtab-box">
          <h3>Security &amp; Transaction Audit Trail</h3>
          <p>
            Immutable logging of session authorizations, muster submissions, voucher updates, 
            and candidate promotion lifecycle operations.
          </p>
          <span className="badge-phase">Security Log Active</span>
        </div>
      )}

      {/* ── Modal: List Vendor Form ──────────────────────────────── */}
      {showVendorModal && (
        <div className="modal-backdrop" onClick={() => setShowVendorModal(false)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingVendorId ? 'Edit Vendor' : 'List Vendor'}</h3>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setShowVendorModal(false)}
              >
                ✕
              </button>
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

              <div className="modal-actions-center">
                <button type="submit" className="btn btn-primary btn-modal-save">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Add Refreshment Report Form ──────────────────── */}
      {showAddReportModal && (
        <div className="modal-backdrop" onClick={() => setShowAddReportModal(false)}>
          <div className="modal-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add Refreshment Report</h3>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setShowAddReportModal(false)}
              >
                ✕
              </button>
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
                    <option key={idx} value={item}>
                      {item}
                    </option>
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
                <span className="form-hint-note">Image will be compressed in-browser before storing.</span>
              </div>

              <div className="modal-actions-center">
                <button type="submit" className="btn btn-primary btn-modal-save">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: View Bill Proof ───────────────────────────────── */}
      {previewProof && (
        <div className="modal-backdrop" onClick={() => setPreviewProof(null)}>
          <div className="modal-dialog-card modal-proof-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{previewProof.title}</h3>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setPreviewProof(null)}
              >
                ✕
              </button>
            </div>
            <div className="modal-proof-body">
              <img src={previewProof.img} alt="Bill Proof Preview" className="proof-img-full" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
