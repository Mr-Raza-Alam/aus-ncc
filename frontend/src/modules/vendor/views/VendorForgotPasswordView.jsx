import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import vendorApi from '../services/vendorApi';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import './VendorAuthView.css';

export default function VendorForgotPasswordView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [form, setForm] = useState({
    identifier: '',
    aadhaarNo: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
    if (success) setSuccess('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirmPassword) {
      setError('New Password and Confirm Password must match.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const res = await vendorApi.forgotPassword({
        identifier: form.identifier,
        aadhaarNo: form.aadhaarNo,
        newPassword: form.newPassword,
      });

      if (res.success) {
        setSuccess('✓ Password successfully reset! Redirecting to Vendor Door...');
        setTimeout(() => {
          navigate(`/vendor/login?unit=${selectedUnit}`);
        }, 2000);
      } else {
        setError(res.message || 'Verification failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error during verification.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vendor-auth-wrapper">
      <InstitutionalTopbar />

      <main className="vendor-auth-main container">
        <div className="vendor-auth-card">
          <div className="vendor-top-nav-row" style={{ marginBottom: '14px' }}>
            <Link to="/entry-gate" className="change-battalion-link" style={{ fontSize: '0.82rem', color: '#64748b', textDecoration: 'none', fontWeight: 600 }}>
              ← Return to Entry Gate
            </Link>
          </div>

          <div className="vendor-auth-header">
            <h2>Reset Password</h2>
            <p>Verify your identity via registered Aadhaar Number to set a new password.</p>
          </div>

          {error && <div className="vendor-auth-alert error">{error}</div>}
          {success && <div className="vendor-auth-alert success" style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46' }}>{success}</div>}

          <form onSubmit={handleSubmit} className="vendor-auth-form">
            <div className="form-group">
              <label className="form-label">Identifier *</label>
              <input
                type="text"
                name="identifier"
                className="form-input"
                placeholder="Shop Reg No., Mobile, or Email"
                required
                value={form.identifier}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Aadhaar *</label>
              <input
                type="text"
                name="aadhaarNo"
                className="form-input"
                placeholder="12-digit Aadhaar Number"
                required
                maxLength="14"
                value={form.aadhaarNo}
                onChange={handleChange}
              />
              <small className="form-help-text">Identity is verified against your registered canteen credentials.</small>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label">Password *</label>
                <input
                  type="password"
                  name="newPassword"
                  className="form-input"
                  placeholder="New Passcode"
                  required
                  value={form.newPassword}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Confirm *</label>
                <input
                  type="password"
                  name="confirmPassword"
                  className="form-input"
                  placeholder="Re-enter Passcode"
                  required
                  value={form.confirmPassword}
                  onChange={handleChange}
                />
              </div>
            </div>

            <button type="submit" className="btn-vendor-primary" disabled={loading}>
              {loading ? 'Verifying...' : 'Reset Password'}
            </button>
          </form>

          <div className="vendor-auth-footer">
            <span>Remember your password? </span>
            <Link to={`/vendor/login?unit=${selectedUnit}`} className="vendor-link">
              Vendor Door
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
