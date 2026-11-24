import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateForgotPasswordView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [form, setForm] = useState({
    identifier: '',
    dob: '',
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
    setError('');
    setSuccess('');

    if (!form.identifier || !form.dob || !form.newPassword || !form.confirmPassword) {
      setError('Please fill in all verification fields.');
      return;
    }

    if (form.newPassword !== form.confirmPassword) {
      setError('New password and Confirm Password do not match.');
      return;
    }

    if (form.newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateForgotPassword({
        identifier: form.identifier,
        dob: form.dob,
        newPassword: form.newPassword,
        unit: selectedUnit,
        cycleYear: '2026-2027',
      });

      if (res.success) {
        setSuccess(res.message || 'Password reset successful! Redirecting to login...');
        setTimeout(() => {
          navigate(`/selection/login?unit=${selectedUnit}`);
        }, 2200);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Verification failed. Please verify your Admission No / Chest No and Date of Birth.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="candidate-page-wrapper">
      <InstitutionalTopbar unit={selectedUnit} />

      <main className="candidate-page-main">
        <div className="candidate-auth-card">
          <div className="candidate-auth-header">
            <h2>Reset Candidate Password</h2>
            <div className="stage-pill">Institutional Verification</div>
          </div>

          {error && <div className="alert-banner error">{error}</div>}
          {success && <div className="alert-banner success">{success}</div>}

          <form onSubmit={handleSubmit} className="candidate-form">
            <div className="form-group">
              <label>Student ID / Admission No OR Chest Number *</label>
              <input
                type="text"
                name="identifier"
                placeholder="e.g. 2026010482 or SD-001"
                value={form.identifier}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label>Date of Birth *</label>
              <input
                type="date"
                name="dob"
                value={form.dob}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>New Password *</label>
                <input
                  type="password"
                  name="newPassword"
                  placeholder="Minimum 6 characters"
                  value={form.newPassword}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label>Confirm New Password *</label>
                <input
                  type="password"
                  name="confirmPassword"
                  placeholder="Re-type new password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn-military-primary" disabled={loading}>
              {loading ? 'Verifying & Updating...' : 'Verify & Reset Password →'}
            </button>
          </form>

          <div className="candidate-auth-footer">
            <p>
              Remembered your credentials?{' '}
              <Link to={`/selection/login?unit=${selectedUnit}`} className="auth-link">
                Back to Candidate Login
              </Link>
            </p>
            <div className="auth-back-link">
              <Link to="/">← Back to AUS-NCC Home</Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
