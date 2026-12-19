import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import { goBackOrFallback } from '../../../shared/utils/navigation';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateLoginView() {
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

  useEffect(() => {
    try {
      sessionStorage.setItem('aus_ncc_selected_unit', selectedUnit);
    } catch {
      // ignore
    }
  }, [selectedUnit]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.identifier || !form.password) {
      setError('Please enter your Admission No / Email and password.');
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateLogin({
        identifier: form.identifier,
        password: form.password,
        unit: selectedUnit,
        cycleYear: '2026-2027',
      });

      if (res.success && res.data) {
        localStorage.setItem('aus_ncc_candidate_token', res.data.token);
        localStorage.setItem('aus_ncc_candidate', JSON.stringify(res.data.applicant));

        if (res.data.applicant.status === 'registered') {
          navigate(`/selection/onboarding?unit=${selectedUnit}`, { replace: true });
        } else {
          navigate(`/selection/dashboard?unit=${selectedUnit}`, { replace: true });
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Login failed. Please verify your credentials and try again.'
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
          <div className="candidate-top-nav-row">
            <button
              type="button"
              className="candidate-top-back-link"
              onClick={() => goBackOrFallback(navigate, '/selection/select-unit')}
            >
              ← Back
            </button>
            <Link to={`/selection/register?unit=${selectedUnit}`} className="candidate-top-switch-link">
              New Applicant? Register →
            </Link>
          </div>

          <div className="candidate-auth-header">
            <h2>Candidate Login</h2>
          </div>

          {error && <div className="alert-banner error">{error}</div>}

          <form onSubmit={handleSubmit} className="candidate-form">
            <div className="form-group">
              <label>Admission No / Email Address / Chest No *</label>
              <input
                type="text"
                name="identifier"
                placeholder="e.g. 2026010482 or SD-001 or email"
                value={form.identifier}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label>Password *</label>
              <input
                type="password"
                name="password"
                placeholder="Your candidate account password"
                value={form.password}
                onChange={handleChange}
                required
              />
              <div className="field-action-row">
                <Link to={`/selection/forgot-password?unit=${selectedUnit}`} className="forgot-password-link">
                  Forgot Password?
                </Link>
              </div>
            </div>

            <button type="submit" className="btn-military-primary" disabled={loading}>
              {loading ? 'Authenticating...' : 'Sign In to Candidate Dashboard →'}
            </button>
          </form>

          <div className="candidate-auth-footer">
            <div className="auth-back-link">
              <Link to="/">← Back to Home Page</Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
