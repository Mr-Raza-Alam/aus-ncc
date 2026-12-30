import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import { goBackOrFallback } from '../../../shared/utils/navigation';
import {
  STRONG_PASSWORD_REGEX,
  PASSWORD_RULE_MESSAGE,
  OTP_VALIDITY_SECONDS,
  formatCountdown,
} from '../../../shared/utils/passwordRule';
import PasswordRuleField from '../../../components/PasswordRuleField/PasswordRuleField';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateRegisterView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);
  const [cadetBatch, setCadetBatch] = useState('2026-2029');
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpInfo, setOtpInfo] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [otpExpirySec, setOtpExpirySec] = useState(0);
  const [ruleOpenSignal, setRuleOpenSignal] = useState(0);

  const [form, setForm] = useState({
    name: '',
    admissionNo: '',
    email: '',
    dob: '',
    department: '',
    password: '',
    confirmPassword: '',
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

  useEffect(() => {
    selectionApi
      .getPublicSettings(selectedUnit, '2026-2027')
      .then((res) => {
        if (res.success && res.data) {
          setIsRegistrationOpen(Boolean(res.data.isRegistrationOpen));
          if (res.data.cadetBatch) {
            setCadetBatch(res.data.cadetBatch);
          }
        }
      })
      .catch(() => {})
      .finally(() => setCheckingStatus(false));
  }, [selectedUnit]);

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

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const t = setTimeout(() => setResendTimer((prev) => prev - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  useEffect(() => {
    if (!otpStep || otpExpirySec <= 0) return undefined;
    const t = setTimeout(() => setOtpExpirySec((prev) => prev - 1), 1000);
    return () => clearTimeout(t);
  }, [otpStep, otpExpirySec]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setOtpInfo('');

    if (
      !form.name ||
      !form.admissionNo ||
      !form.email ||
      !form.dob ||
      !form.department ||
      !form.password ||
      !form.confirmPassword
    ) {
      setError('Please fill in all registration fields including Date of Birth.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    if (!STRONG_PASSWORD_REGEX.test(form.password)) {
      setError(PASSWORD_RULE_MESSAGE);
      setRuleOpenSignal((n) => n + 1);
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.sendCandidateRegisterOtp({
        name: form.name.trim(),
        admissionNo: form.admissionNo.trim(),
        email: form.email.trim(),
        unit: selectedUnit,
      });
      setOtpStep(true);
      setOtp('');
      setOtpInfo(res.message || `4-digit OTP sent to ${form.email.trim()}.`);
      setResendTimer(60);
      setOtpExpirySec(OTP_VALIDITY_SECONDS);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Could not send verification OTP. Please check your details.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    setError('');

    if (!/^\d{4}$/.test(otp.trim())) {
      setError('Please enter the 4-digit OTP sent to your email.');
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateRegister({
        ...form,
        otp: otp.trim(),
        unit: selectedUnit,
      });
      if (res.success && res.data) {
        localStorage.setItem('aus_ncc_candidate_token', res.data.token);
        localStorage.setItem('aus_ncc_candidate', JSON.stringify(res.data.applicant));
        navigate(`/selection/onboarding?unit=${selectedUnit}`, { replace: true });
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'OTP verification failed. Please check the code and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const unitDisplayName = selectedUnit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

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
            <Link to={`/selection/login?unit=${selectedUnit}`} className="candidate-top-switch-link">
              Already Registered? Login →
            </Link>
          </div>

          <div className="candidate-auth-header">
            <h2>New Cadet Enrollment Registration</h2>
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
                The online enrollment application window for the <strong>{cadetBatch}</strong> intake has
                concluded by order of {unitDisplayName} Administration. New applications are no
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
                  to={`/selection/login?unit=${selectedUnit}`}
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
              {!otpStep ? (
                <form onSubmit={handleSendOtp} className="candidate-form">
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
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Email Address * (legitimate email)</label>
                      <input
                        type="email"
                        name="email"
                        placeholder="e.g. name@aus.ac.in or gmail.com"
                        value={form.email}
                        onChange={handleChange}
                        required
                      />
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
                  </div>

                  <div className="form-row">
                    <PasswordRuleField
                      id="candidate-reg-password"
                      name="password"
                      label="Create Password"
                      value={form.password}
                      onChange={handleChange}
                      inputClassName=""
                      labelClassName=""
                      openSignal={ruleOpenSignal}
                    />

                    <div className="form-group">
                      <label>Confirm Password *</label>
                      <input
                        type="password"
                        name="confirmPassword"
                        placeholder="Re-enter password"
                        value={form.confirmPassword}
                        onChange={handleChange}
                        required
                      />
                    </div>
                  </div>

                  <button type="submit" className="btn-military-primary" disabled={loading}>
                    {loading ? 'Sending Verification OTP...' : 'Verify Email & Proceed →'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyAndRegister} className="candidate-form">
                  {otpInfo && <div className="alert-banner success">{otpInfo}</div>}

                  <div className="form-group">
                    <label>Enter 4-Digit Email OTP *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="Enter 4-digit OTP"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      style={{ fontSize: '1.25rem', letterSpacing: '0.45em', textAlign: 'center', fontWeight: 700 }}
                      required
                      autoFocus
                    />
                    {otpExpirySec > 0 ? (
                      <span className="field-hint">
                        Code sent to <strong>{form.email}</strong> · OTP expires in{' '}
                        <strong style={{ color: otpExpirySec <= 60 ? '#b45309' : '#1a237e', fontVariantNumeric: 'tabular-nums' }}>
                          {formatCountdown(otpExpirySec)}
                        </strong>
                      </span>
                    ) : (
                      <span role="alert" className="field-hint" style={{ color: '#b91c1c', fontWeight: 600 }}>
                        OTP has expired. Please resend OTP.
                      </span>
                    )}
                  </div>

                  <button type="submit" className="btn-military-primary" disabled={loading || otpExpirySec <= 0}>
                    {loading ? 'Verifying & Creating Profile...' : 'Verify OTP & Continue →'}
                  </button>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '0.88rem' }}>
                    <button
                      type="button"
                      className="auth-link"
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                      onClick={() => {
                        setOtpStep(false);
                        setError('');
                        setOtpInfo('');
                      }}
                    >
                      ← Edit Details
                    </button>

                    <button
                      type="button"
                      className="auth-link"
                      style={{ background: 'none', border: 'none', cursor: resendTimer > 0 ? 'not-allowed' : 'pointer', padding: 0, opacity: resendTimer > 0 ? 0.6 : 1 }}
                      disabled={resendTimer > 0 || loading}
                      onClick={() => handleSendOtp(null)}
                    >
                      {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                    </button>
                  </div>
                </form>
              )}

              <div className="candidate-auth-footer">
                <div className="auth-back-link">
                  <Link to="/">← Back to Home Page</Link>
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
