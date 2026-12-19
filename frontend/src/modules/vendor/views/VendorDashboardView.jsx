import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import vendorApi from '../services/vendorApi';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import Footer from '../../../components/Footer/Footer';
import './VendorDashboardView.css';

// Master Refreshment Records sourced directly from System Administration -> Vendor Management (Admin)
const ADMIN_REFRESHMENT_RECORDS = [
  {
    id: 'REF-101',
    unit: '3AB',
    date: '21 Nov 2026',
    time: '09:15 AM',
    billAmount: 1332,
    billProof: '/glimpses/ncc_pic12.jpeg',
    status: 'Pending',
  },
  {
    id: 'REF-102',
    unit: '3AB',
    date: '14 Nov 2026',
    time: '09:10 AM',
    billAmount: 1368,
    billProof: '/glimpses/ncc_pic11.jpeg',
    status: 'Pending',
  },
  {
    id: 'REF-103',
    unit: '3AB',
    date: '07 Nov 2026',
    time: '09:20 AM',
    billAmount: 1296,
    billProof: '/glimpses/ncc_pic1.jpeg',
    status: 'Paid',
  },
  {
    id: 'REF-201',
    unit: '62AB',
    date: '21 Nov 2026',
    time: '09:25 AM',
    billAmount: 936,
    billProof: '/glimpses/ncc_pic7.jpeg',
    status: 'Pending',
  },
  {
    id: 'REF-202',
    unit: '62AB',
    date: '14 Nov 2026',
    time: '09:15 AM',
    billAmount: 900,
    billProof: '/glimpses/ncc_pic9.jpeg',
    status: 'Paid',
  },
];

export default function VendorDashboardView() {
  const navigate = useNavigate();
  const location = useLocation();
  const [flashMessage, setFlashMessage] = useState(location.state?.flashMessage || '');
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [vendor, setVendor] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('aus_ncc_vendor_user') || '{}');
    } catch {
      return {};
    }
  });

  // Profile Menu Dropdown state
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef(null);

  // Sub-table switch: 'refreshment' or 'billing'
  const [activeSubTable, setActiveSubTable] = useState('refreshment');

  // Modal: Record Payment from Unit
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    time: '10:00 AM',
    amount: '',
    reference: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  // Modal: View Proof
  const [proofPreview, setProofPreview] = useState(null);

  // Sourced from Admin Vendor Management scoped to current battalion
  const scopedAdminRecords = ADMIN_REFRESHMENT_RECORDS.filter((r) => r.unit === selectedUnit);

  // Payments / Billing Ledger records (sourced from vendor recorded payments)
  const [paymentsList, setPaymentsList] = useState(vendor.payments || [
    {
      date: '08 Nov 2026',
      time: '11:30 AM',
      amount: selectedUnit === '3AB' ? 1296 : 900,
      reference: selectedUnit === '3AB' ? 'SBI92837410294' : 'PNB81726354192',
    },
  ]);

  // Handle outside clicks to close profile menu
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('aus_ncc_vendor_token');
    if (!token && !vendor.id) {
      navigate(`/vendor/login?unit=${selectedUnit}`);
      return;
    }

    if (vendor.id) {
      vendorApi
        .getDashboard(vendor.id)
        .then((res) => {
          if (res.success && res.vendor) {
            setVendor(res.vendor);
            if (res.vendor.payments && res.vendor.payments.length > 0) {
              setPaymentsList(res.vendor.payments);
            }
          }
        })
        .catch(() => {});
    }
  }, [selectedUnit, navigate, vendor.id]);

  const handleLogout = () => {
    setProfileOpen(false);
    localStorage.removeItem('aus_ncc_vendor_token');
    localStorage.removeItem('aus_ncc_vendor_user');
    navigate(`/vendor/login?unit=${selectedUnit}`);
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!paymentForm.amount || !paymentForm.reference) return;

    setSavingPayment(true);
    try {
      const res = await vendorApi.recordPayment({
        vendorId: vendor.id || vendor._id,
        date: paymentForm.date,
        time: paymentForm.time || '10:00 AM',
        amount: Number(paymentForm.amount),
        reference: paymentForm.reference,
      });

      if (res.success && res.payments) {
        setPaymentsList(res.payments);
        setShowPaymentModal(false);
        setPaymentForm({
          date: new Date().toISOString().slice(0, 10),
          time: '10:00 AM',
          amount: '',
          reference: '',
        });
      }
    } catch (err) {
      console.error('Error saving payment:', err);
    } finally {
      setSavingPayment(false);
    }
  };

  const totalBilled = scopedAdminRecords.reduce((acc, curr) => acc + curr.billAmount, 0);
  const totalReceived = paymentsList.reduce((acc, curr) => acc + curr.amount, 0);
  const pendingDue = Math.max(0, totalBilled - totalReceived);

  const getInitials = (name) => {
    if (!name) return 'V';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="vendor-dashboard-wrapper">
      <InstitutionalTopbar />

      <main className="vendor-dashboard-main container">
        {flashMessage && (
          <div
            style={{
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#065f46',
              padding: '12px 16px',
              borderRadius: '8px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.9rem',
              fontWeight: 600,
            }}
          >
            <span>{flashMessage}</span>
            <button
              type="button"
              onClick={() => setFlashMessage('')}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '1.15rem',
                fontWeight: 700,
                cursor: 'pointer',
                color: 'inherit',
              }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}
        {/* Top Header Bar with Profile Menu */}
        <div className="vendor-top-bar">
          <div>
            <h1 className="vendor-portal-title">Vendor Refreshment Station</h1>
            <p className="vendor-portal-subtitle">
              Refreshment dispatches, packet confirmations, and billing settlement ledger.
            </p>
          </div>

          {/* Profile Menu Dropdown (like Admin Dashboard) */}
          <div className="vendor-profile-menu-container" ref={profileMenuRef}>
            <button
              type="button"
              className="vendor-profile-btn"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-expanded={profileOpen}
            >
              <div className="vendor-avatar-circle">{getInitials(vendor.name || 'Vendor')}</div>
              <div className="vendor-profile-meta">
                <span className="vendor-profile-name">{vendor.name || 'Proprietor'}</span>
                <span className="vendor-profile-role">Canteen Partner</span>
              </div>
              <span className="vendor-chevron">▾</span>
            </button>

            {profileOpen && (
              <div className="vendor-dropdown-card">
                <div className="vendor-dropdown-header">
                  <div className="vendor-avatar-circle large">{getInitials(vendor.name || 'Vendor')}</div>
                  <div className="vendor-dropdown-details">
                    <div className="vendor-dropdown-name">{vendor.name || 'Proprietor'}</div>
                    <div className="vendor-dropdown-canteen">{vendor.canteen || 'Annapurna Hotel'}</div>
                    <div className="vendor-dropdown-submeta">
                      {selectedUnit === '3AB' ? '3 Assam Bn NCC' : '62 Assam Bn NCC'} • {vendor.registration || 'TR-AU-9821'}
                    </div>
                  </div>
                </div>

                <div className="vendor-dropdown-links">
                  <button
                    type="button"
                    className="vendor-dropdown-item logout-item"
                    onClick={handleLogout}
                  >
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Section 1: Strict 50:50 Top Layout */}
        <section className="vendor-section-grid-50-50">
          {/* Left Card: Vendor Demography Card */}
          <div className="vendor-card vendor-demography-card">
            <div className="vendor-card-header">
              <span className="vendor-card-badge">Canteen Partner</span>
              <h3 className="vendor-card-title">{vendor.canteen || (selectedUnit === '3AB' ? 'Annapurna Hotel & Refreshments' : 'Maa Kali Canteen & Bakery')}</h3>
            </div>
            <div className="vendor-details-grid">
              <div className="vendor-detail-item">
                <span className="detail-label">Registration</span>
                <span className="detail-value">{vendor.registration || (selectedUnit === '3AB' ? 'TR-AU-9821' : 'TR-AU-6201')}</span>
              </div>
              <div className="vendor-detail-item">
                <span className="detail-label">Proprietor</span>
                <span className="detail-value">{vendor.name || (selectedUnit === '3AB' ? 'Rameshwar Nath' : 'Debabrata Das')}</span>
              </div>
              <div className="vendor-detail-item">
                <span className="detail-label">Contact</span>
                <span className="detail-value">{vendor.mobile || (selectedUnit === '3AB' ? '+91 94350 11223' : '+91 98640 44556')}</span>
              </div>
              <div className="vendor-detail-item">
                <span className="detail-label">Affiliated Unit</span>
                <span className="detail-value">{selectedUnit === '3AB' ? '3 Assam Bn NCC (SD & SW)' : '62 Assam Bn NCC (SW)'}</span>
              </div>
              <div className="vendor-detail-item full-span">
                <span className="detail-label">Address</span>
                <span className="detail-value">{vendor.address || 'Assam University Commercial Complex, Silchar'}</span>
              </div>
            </div>
          </div>

          {/* Right Card: Record Payment & Settlement Summary */}
          <div className="vendor-card vendor-settlement-card">
            <div className="vendor-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                {/* Same background color as [Canteen Partner] badge on left card */}
                <span className="vendor-card-badge">Settlement Summary</span>
                <h3 className="vendor-card-title">Disbursement Ledger</h3>
              </div>
              <button
                type="button"
                className="btn-record-payment"
                onClick={() => setShowPaymentModal(true)}
              >
                + Record Payment
              </button>
            </div>

            <div className="vendor-metrics-row">
              <div className="vendor-metric-box">
                <span className="metric-label">Total Billed</span>
                <span className="metric-value">₹{totalBilled.toLocaleString('en-IN')}</span>
              </div>
              <div className="vendor-metric-box">
                <span className="metric-label">Paid by Unit</span>
                <span className="metric-value text-success">₹{totalReceived.toLocaleString('en-IN')}</span>
              </div>
              <div className="vendor-metric-box">
                <span className="metric-label">Pending Balance</span>
                <span className="metric-value text-danger">₹{pendingDue.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {paymentsList.length > 0 && (
              <div className="recent-payments-strip">
                <span className="strip-title">Recent Credit:</span>
                <span className="strip-details">
                  ₹{paymentsList[0].amount} on {paymentsList[0].date} at {paymentsList[0].time || '10:00 AM'} (Ref: {paymentsList[0].reference})
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Split Table into 2 Clean Sub-Tables */}
        <section className="vendor-ledger-section">
          {/* Sub-Table Switcher Tabs */}
          <div className="vendor-subtable-switcher">
            <button
              type="button"
              className={`vendor-subtab-btn ${activeSubTable === 'refreshment' ? 'active' : ''}`}
              onClick={() => setActiveSubTable('refreshment')}
            >
              Refreshment Record
            </button>
            <button
              type="button"
              className={`vendor-subtab-btn ${activeSubTable === 'billing' ? 'active' : ''}`}
              onClick={() => setActiveSubTable('billing')}
            >
              Billing Ledger
            </button>
          </div>

          {/* Sub-Table 1: Refreshment Record (Source: Admin Vendor Management) */}
          {activeSubTable === 'refreshment' && (
            <div className="table-responsive">
              <table className="modern-table vendor-table">
                <thead>
                  <tr>
                    <th>S No.</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Bill Amount</th>
                    <th style={{ textAlign: 'center' }}>Bill-Proof</th>
                    <th style={{ textAlign: 'center' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedAdminRecords.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                        No refreshment records posted by unit yet.
                      </td>
                    </tr>
                  ) : (
                    scopedAdminRecords.map((item, idx) => (
                      <tr key={item.id}>
                        <td>{idx + 1}</td>
                        <td>
                          <strong>{item.date}</strong>
                        </td>
                        <td>{item.time}</td>
                        <td>
                          <strong>₹{item.billAmount.toLocaleString('en-IN')}</strong>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn-view-proof"
                            onClick={() => setProofPreview(item.billProof)}
                            title="View Cash Memo Proof"
                          >
                            👁 View
                          </button>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`status-pill ${item.status === 'Paid' ? 'paid' : 'pending'}`}>
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Table 2: Billing Ledger (Source: Vendor Record Payment Submissions) */}
          {activeSubTable === 'billing' && (
            <div className="table-responsive">
              <table className="modern-table vendor-table">
                <thead>
                  <tr>
                    <th>S No.</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Credit Amount</th>
                    <th>Reference / UTR</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentsList.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                        No payment receipts recorded yet. Click <strong>+ Record Payment</strong> above to add one.
                      </td>
                    </tr>
                  ) : (
                    paymentsList.map((p, idx) => (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        <td>
                          <strong>{p.date}</strong>
                        </td>
                        <td>{p.time || '10:00 AM'}</td>
                        <td>
                          <strong className="text-success">₹{Number(p.amount).toLocaleString('en-IN')}</strong>
                        </td>
                        <td>
                          <span className="reference-code">{p.reference}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Modal: Record Payment from Unit */}
      {showPaymentModal && (
        <div className="vendor-modal-backdrop">
          <div className="vendor-modal-card">
            <div className="vendor-modal-header">
              <h3>Record Payment from Unit</h3>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setShowPaymentModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSavePayment} className="vendor-modal-form">
              <div className="form-group">
                <label className="form-label">Date *</label>
                <input
                  type="date"
                  required
                  className="form-input"
                  value={paymentForm.date}
                  onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Time *</label>
                <input
                  type="time"
                  required
                  className="form-input"
                  value={paymentForm.time}
                  onChange={(e) => setPaymentForm({ ...paymentForm, time: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Amount (₹) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  className="form-input"
                  placeholder="Lump-Sum Disbursed Amount"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Reference / UTR *</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  placeholder="UTR / Cheque / Bank Reference Number"
                  value={paymentForm.reference}
                  onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                />
              </div>

              <div className="vendor-modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => setShowPaymentModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-submit-save"
                  disabled={savingPayment}
                >
                  {savingPayment ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Proof Preview */}
      {proofPreview && (
        <div className="vendor-modal-backdrop" onClick={() => setProofPreview(null)}>
          <div className="vendor-proof-modal" onClick={(e) => e.stopPropagation()}>
            <div className="vendor-modal-header">
              <h3>Official Cash Memo Proof</h3>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setProofPreview(null)}
              >
                ✕
              </button>
            </div>
            <div className="proof-image-container">
              <img src={proofPreview} alt="Official Bill Proof" className="proof-modal-img" />
            </div>
          </div>
        </div>
      )}

      {/* Ample bottom spacing before institutional footer */}
      <div className="vendor-bottom-spacer" style={{ height: '56px' }} />

      <Footer />
    </div>
  );
}
