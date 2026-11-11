import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import CandidateNavbar from '../../../components/Navbar/CandidateNavbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateRegisterView() {
  const navigate = useNavigate();
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);
  const [form, setForm] = useState({
    name: '',
    admissionNo: '',
    email: '',
    department: '',
    password: '',
    confirmPassword: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    selectionApi
      .getPublicSettings('3AB', '2026-2027')
      .then((res) => {
        if (res.success && res.data) {
          setIsRegistrationOpen(Boolean(res.data.isRegistrationOpen));
        }
      })
      .catch(() => {})
      .finally(() => setCheckingStatus(false));
  }, []);

  const departments = [
    'Computer Science & Engineering',
    'Electronics & Communication Engineering',
    'Agricultural Engineering',
    'Applied Science & Humanities',
    'Physics',
    'Chemistry',
    'Mathematics',
    'Life Science & Bioinformatics',
    'Biotechnology',
    'Ecology & Environmental Science',
    'Business Administration (MBA)',
    'Commerce',
    'Economics',
    'English',
    'History',
    'Political Science',
    'Sociology',
    'Social Work',
    'Visual Arts',
    'Law',
    'Pharmaceutical Sciences',
    'Other Undergraduate Department',
  ];

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (
      !form.name ||
      !form.admissionNo ||
      !form.email ||
      !form.department ||
      !form.password ||
      !form.confirmPassword
    ) {
      setError('Please fill in all registration fields.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateRegister(form);
      if (res.success && res.data) {
        localStorage.setItem('aus_ncc_candidate_token', res.data.token);
        localStorage.setItem('aus_ncc_candidate', JSON.stringify(res.data.applicant));
        navigate('/selection/onboarding');
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Registration failed. Please check your details and try again.'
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
            <h2>New Cadet Enrollment Registration</h2>
            <p className="subtitle">
              3 Assam Battalion NCC • Assam University Silchar • 2026–2027 Intake
            </p>
            <div className="stage-pill">Stage 1 of 5: Candidate Registration</div>
          </div>

          {error && <div className="alert-banner error">{error}</div>}

          {!checkingStatus && !isRegistrationOpen ? (
            <div style={{ textAlign: 'center', padding: '24px 8px' }}>
              <div style={{ fontSize: '3rem', marginBottom: '12px' }}>⛔</div>
              <h3 style={{ color: 'var(--navy)', marginBottom: '8px' }}>Registrations Closed</h3>
              <p
                style={{
                  color: '#64748b',
                  fontSize: '0.92rem',
                  lineHeight: '1.6',
                  maxWidth: '440px',
                  margin: '0 auto 24px',
                }}
              >
                The online enrollment application window for the <strong>2026–2027</strong> intake has
                concluded by order of 3 Assam Battalion NCC Administration. New applications are no
                longer being accepted.
              </p>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '16px',
                  marginBottom: '20px',
                }}
              >
                <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: '#475569' }}>
                  Already registered for this intake? Check your status &amp; scorecards:
                </p>
                <Link
                  to="/selection/login"
                  className="btn-military-primary"
                  style={{
                    display: 'inline-block',
                    maxWidth: '280px',
                    textDecoration: 'none',
                    padding: '10px 20px',
                  }}
                >
                  Go to Candidate Login →
                </Link>
              </div>
              <Link
                to="/"
                style={{ color: '#64748b', fontSize: '0.85rem', textDecoration: 'none' }}
              >
                ← Return to AUS-NCC Home
              </Link>
            </div>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="candidate-form">
                <div className="form-group">
                  <label>Full Name (as per University Records) *</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="e.g. Rahul Sharma"
                    value={form.name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>University Admission / Student ID *</label>
                    <input
                      type="text"
                      name="admissionNo"
                      placeholder="e.g. 2026010482"
                      value={form.admissionNo}
                      onChange={handleChange}
                      required
                    />
                    <span className="field-hint">Your Assam University student registration / roll no.</span>
                  </div>

                  <div className="form-group">
                    <label>Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      placeholder="name@aus.ac.in or gmail.com"
                      value={form.email}
                      onChange={handleChange}
                      required
                    />
                    <span className="field-hint">Used for selection notifications and DG NCC verification.</span>
                  </div>
                </div>

                <div className="form-group">
                  <label>Academic Department *</label>
                  <select
                    name="department"
                    value={form.department}
                    onChange={handleChange}
                    required
                  >
                    <option value="">-- Select Your Department --</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Create Password *</label>
                    <input
                      type="password"
                      name="password"
                      placeholder="Minimum 6 characters"
                      value={form.password}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Confirm Password *</label>
                    <input
                      type="password"
                      name="confirmPassword"
                      placeholder="Re-type password"
                      value={form.confirmPassword}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="btn-military-primary" disabled={loading}>
                  {loading ? 'Creating Your Profile...' : 'Register & Proceed to Onboarding →'}
                </button>
              </form>

              <div className="candidate-auth-footer">
                <p>
                  Already registered for this selection cycle?{' '}
                  <Link to="/selection/login" className="auth-link">
                    Candidate Login Here
                  </Link>
                </p>
                <div className="auth-back-link">
                  <Link to="/">← Back to AUS-NCC Home</Link>
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
