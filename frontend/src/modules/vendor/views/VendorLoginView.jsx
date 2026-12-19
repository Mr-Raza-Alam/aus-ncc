import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import vendorApi from '../services/vendorApi';
import { goBackOrFallback } from '../../../shared/utils/navigation';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import './VendorAuthView.css';

export default function VendorLoginView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [form, setForm] = useState({
    identifier: '',
    password: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await vendorApi.login({
        identifier: form.identifier,
        password: form.password,
        unit: selectedUnit,
      });

      if (res.success && res.token) {
        localStorage.setItem('aus_ncc_vendor_token', res.token);
        localStorage.setItem('aus_ncc_vendor_user', JSON.stringify(res.vendor));

        if (!res.vendor.isOnboarded) {
          navigate(`/vendor/onboarding?unit=${selectedUnit}`, { replace: true });
        } else {
          navigate(`/vendor/dashboard?unit=${selectedUnit}`, { replace: true });
        }
      } else {
        setError(res.message || 'Login failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vendor-auth-wrapper">
      <InstitutionalTopbar />

      <main className="vendor-auth-main container">
        <div className="vendor-auth-card">
          <div
            className="vendor-top-nav-row"
            style={{
              marginBottom: '14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <button
              type="button"
              onClick={() => goBackOrFallback(navigate, '/entry-gate')}
              className="change-battalion-link"
              style={{ fontSize: '0.82rem', color: '#64748b', textDecoration: 'none', fontWeight: 600 }}
            >
              ← Back
            </button>
            <Link
              to={`/vendor/register?unit=${selectedUnit}`}
              style={{ fontSize: '0.82rem', color: '#1a237e', textDecoration: 'none', fontWeight: 700 }}
            >
              New Vendor? Register →
            </Link>
          </div>

          <div className="vendor-auth-header">
            <h2>Vendor Door</h2>
            <p>Access your authorized NCC refreshment and billing station.</p>
          </div>

          {error && <div className="vendor-auth-alert error">{error}</div>}

          <form onSubmit={handleSubmit} className="vendor-auth-form">
            <div className="form-group">
              <label className="form-label">Identifier *</label>
              <input
                type="text"
                name="identifier"
                className="form-input"
                placeholder="Shop Reg No. or Mobile Number"
                required
                value={form.identifier}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password *</label>
              <input
                type="password"
                name="password"
                className="form-input"
                placeholder="Passcode"
                required
                value={form.password}
                onChange={handleChange}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                <Link to={`/vendor/forgot-password?unit=${selectedUnit}`} className="vendor-forgot-link">
                  Forgot Password?
                </Link>
              </div>
            </div>

            <button type="submit" className="btn-vendor-primary" disabled={loading}>
              {loading ? 'Authenticating...' : 'Login'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

