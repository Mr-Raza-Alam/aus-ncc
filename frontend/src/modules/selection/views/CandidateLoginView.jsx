import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import CandidateNavbar from '../../../components/Navbar/CandidateNavbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateLoginView() {
  const navigate = useNavigate();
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
    setError('');

    if (!form.identifier || !form.password) {
      setError('Please enter your Admission No / Email / Chest No and password.');
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateLogin({
        identifier: form.identifier,
        password: form.password,
        unit: '3AB',
        cycleYear: '2026-2027',
      });

      if (res.success && res.data) {
        localStorage.setItem('aus_ncc_candidate_token', res.data.token);
        localStorage.setItem('aus_ncc_candidate', JSON.stringify(res.data.applicant));

        if (res.data.applicant.status === 'registered') {
          navigate('/selection/onboarding');
        } else {
          navigate('/selection/dashboard');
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
      <CandidateNavbar />

      <main className="candidate-page-main">
        <div className="candidate-auth-card">
          <div className="candidate-auth-header">
            <div className="ncc-badge-ring">
              <span className="ncc-badge-text">3 AB</span>
            </div>
            <h2>Candidate Login</h2>
            <p className="subtitle">
              AUS-NCC Selection &amp; Enrollment Portal • 2026–2027 Intake
            </p>
            <div className="stage-pill">Track Selection Status &amp; Chest Number</div>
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
              <span className="field-hint">
                Enter the student ID or email used during registration, or your assigned Chest Number.
              </span>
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
            </div>

            <button type="submit" className="btn-military-primary" disabled={loading}>
              {loading ? 'Authenticating...' : 'Sign In to Candidate Dashboard →'}
            </button>
          </form>

          <div className="candidate-auth-footer">
            <p>
              New applicant?{' '}
              <Link to="/selection/register" className="auth-link">
                Register for Enrollment Here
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
