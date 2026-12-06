import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import vendorApi from '../services/vendorApi';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import './VendorAuthView.css';

export default function VendorRegisterView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [form, setForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    confirm: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) {
      setError('Password and Confirm Password must match.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await vendorApi.register({
        unit: selectedUnit,
        name: form.name,
        email: form.email,
        mobile: form.mobile,
        password: form.password,
      });

      if (res.success && res.token) {
        localStorage.setItem('aus_ncc_vendor_token', res.token);
        localStorage.setItem('aus_ncc_vendor_user', JSON.stringify(res.vendor));
        navigate(`/vendor/onboarding?unit=${selectedUnit}`);
      } else {
        setError(res.message || 'Registration failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error during registration.');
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
            <h2>Vendor Registration</h2>
            <p>Enroll your establishment as an authorized NCC refreshment partner.</p>
          </div>

          {error && <div className="vendor-auth-alert error">{error}</div>}

          <form onSubmit={handleSubmit} className="vendor-auth-form">
            <div className="form-group">
              <label className="form-label">Name *</label>
              <input
                type="text"
                name="name"
                className="form-input"
                placeholder="Owner / Manager Name"
                required
                value={form.name}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Email *</label>
              <input
                type="email"
                name="email"
                className="form-input"
                placeholder="Official Email Address"
                required
                value={form.email}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Mobile *</label>
              <input
                type="tel"
                name="mobile"
                className="form-input"
                placeholder="+91 Mobile Number"
                required
                value={form.mobile}
                onChange={handleChange}
              />
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label">Password *</label>
                <input
                  type="password"
                  name="password"
                  className="form-input"
                  placeholder="Secret Passcode"
                  required
                  value={form.password}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Confirm *</label>
                <input
                  type="password"
                  name="confirm"
                  className="form-input"
                  placeholder="Re-enter Password"
                  required
                  value={form.confirm}
                  onChange={handleChange}
                />
              </div>
            </div>

            <button type="submit" className="btn-vendor-primary" disabled={loading}>
              {loading ? 'Processing...' : 'Register'}
            </button>
          </form>

          <div className="vendor-auth-footer">
            <span>Already registered? </span>
            <Link to={`/vendor/login?unit=${selectedUnit}`} className="vendor-link">
              Login
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

