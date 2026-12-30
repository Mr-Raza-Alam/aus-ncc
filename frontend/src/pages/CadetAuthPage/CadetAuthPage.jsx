import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import { goBackOrFallback } from '../../shared/utils/navigation';
import {
  STRONG_PASSWORD_REGEX,
  PASSWORD_RULE_MESSAGE,
  OTP_VALIDITY_SECONDS,
  formatCountdown,
} from '../../shared/utils/passwordRule';
import { DEPARTMENT_OPTIONS } from '../../shared/data/academicOptions';
import FormInput from '../../components/FormInput/FormInput';
import PasswordRuleField from '../../components/PasswordRuleField/PasswordRuleField';
import SearchableSelect from '../../components/SearchableSelect/SearchableSelect';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './CadetAuthPage.css';

export default function CadetAuthPage() {
  const [authMode, setAuthMode] = useState('register'); // 'register' or 'login'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpInfo, setOtpInfo] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [otpExpirySec, setOtpExpirySec] = useState(0);
  const [ruleOpenSignal, setRuleOpenSignal] = useState(0);

  // Registration form fields
  const [regimentalNo, setRegimentalNo] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Login form fields
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const { login, sendCadetRegisterOtp, registerCadet, user: authUser, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Prevent already signed-in cadets/officers from seeing login/registration on mobile Back swipe
  useEffect(() => {
    if (authLoading || !authUser) return;
    if (authUser.mustChangePassword) {
      navigate('/change-password', { replace: true });
      return;
    }
    const isOfficer =
      authUser.roles?.includes('lead_admin') ||
      authUser.roles?.includes('cto') ||
      authUser.roles?.includes('suo');
    if (isOfficer || authUser.profileCompleted) {
      navigate('/dashboard', { replace: true });
    }
  }, [authUser, authLoading, navigate]);

  const searchParams = new URLSearchParams(location.search);
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const preferredUnit = searchParams.get('unit') || sessionUnit || '3AB';
  const initialMode = searchParams.get('mode');

  useEffect(() => {
    setAuthMode(initialMode === 'login' ? 'login' : 'register');
  }, [initialMode]);

  // Save selected unit to session so it persists across refreshes/re-renders
  useEffect(() => {
    if (preferredUnit) {
      try {
        sessionStorage.setItem('aus_ncc_selected_unit', preferredUnit);
      } catch {
        // ignore
      }
    }
  }, [preferredUnit]);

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

  const unitDisplayName = preferredUnit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setOtpInfo('');

    if (!regimentalNo.trim() || !name.trim() || !department.trim() || !email.trim() || !password || !confirmPassword) {
      setError('Please fill in all mandatory fields including Department and Email-ID.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    if (!STRONG_PASSWORD_REGEX.test(password)) {
      setError(PASSWORD_RULE_MESSAGE);
      setRuleOpenSignal((n) => n + 1);
      return;
    }

    setLoading(true);
    try {
      const res = await sendCadetRegisterOtp({
        regimentalNo: regimentalNo.trim(),
        name: name.trim(),
        email: email.trim(),
        unit: preferredUnit || '3AB',
      });
      setOtpStep(true);
      setOtp('');
      setOtpInfo(res.message || `4-digit OTP sent to ${email.trim()}.`);
      setResendTimer(60);
      setOtpExpirySec(OTP_VALIDITY_SECONDS);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not send verification OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!/^\d{4}$/.test(otp.trim())) {
      setError('Please enter the 4-digit OTP sent to your email.');
      return;
    }

    setLoading(true);
    try {
      await registerCadet({
        regimentalNo: regimentalNo.trim(),
        name: name.trim(),
        department: department.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        otp: otp.trim(),
        unit: preferredUnit || '3AB',
      });

      // After successful OTP verification & registration, proceed immediately to Onboarding
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!loginIdentifier.trim() || !loginPassword) {
      setError('Please enter both your Regimental No. and password.');
      return;
    }

    setLoading(true);
    try {
      const result = await login(loginIdentifier.trim(), loginPassword, preferredUnit || '3AB');

      if (!result.profileCompleted) {
        navigate('/onboarding', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.message;
      if (serverMsg === 'Invalid credentials.' || err.response?.status === 401) {
        setError('Incorrect Regimental No. or Password. Please recheck your credentials or register your profile if visiting for the first time.');
      } else if (serverMsg?.includes('suspended')) {
        setError('Your cadet account is suspended. Please contact your company commander or CTO.');
      } else {
        setError(serverMsg || 'Cadet sign in failed. Please verify your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="cadet-auth-page">
      {/* ── Fixed Institutional Topbar with Inverted Pyramid ── */}
      <InstitutionalTopbar unit={preferredUnit} />

      <div className="cadet-auth-container-body">
        <div className="cadet-auth-card">
          {/* ── Top Navigation Row: Back Link + Mode Switcher ──── */}
          <div className="cadet-top-nav-row">
            <button
              type="button"
              className="change-battalion-link"
              onClick={() => goBackOrFallback(navigate, '/entry-gate')}
            >
              ← Back
            </button>
            {authMode === 'register' ? (
              <button
                type="button"
                className="top-mode-switch-link"
                onClick={() => {
                  setAuthMode('login');
                  setOtpStep(false);
                  setError('');
                  setOtpInfo('');
                  navigate(`/login/cadet?unit=${preferredUnit}&mode=login`);
                }}
              >
                Already Registered? Login →
              </button>
            ) : (
              <button
                type="button"
                className="top-mode-switch-link"
                onClick={() => {
                  setAuthMode('register');
                  setError('');
                  navigate(`/login/cadet?unit=${preferredUnit}&mode=register`);
                }}
              >
                1st Time? Register →
              </button>
            )}
          </div>

          {/* ── Header ───────────────────────────────────────── */}
          <div className="cadet-auth-header">
            {authMode === 'register' ? (
              <>
                <h1>Cadet Registration</h1>
                <p className="cadet-unit-subtitle">
                  First time visiting? Verify your unit record &amp; email to enter the Cadet Room.
                </p>
              </>
            ) : (
              <>
                <h1>Cadet Room</h1>
                <p className="cadet-unit-subtitle">
                  Sign in with your Regimental No. to access your cadet dashboard.
                </p>
              </>
            )}
          </div>

          {/* ── Interactive Flash-Card Alert ───────────────────── */}
          {error && (
            <div className="cadet-flash-alert" role="alert">
              <div className="flash-alert-icon">⚠️</div>
              <div className="flash-alert-content">
                <span className="flash-alert-title">Cadet Authentication Notice</span>
                <p className="flash-alert-desc">{error}</p>
              </div>
              <button
                type="button"
                className="flash-alert-close"
                onClick={() => setError('')}
                title="Dismiss alert"
                aria-label="Dismiss alert"
              >
                ×
              </button>
            </div>
          )}

          {/* ── Form: Mode A (Registration with 4-Digit Email OTP) ── */}
          {authMode === 'register' ? (
            !otpStep ? (
              <form onSubmit={handleSendOtp} className="cadet-auth-form">
                <FormInput
                  label="Regimental No. *"
                  name="regimentalNo"
                  type="text"
                  value={regimentalNo}
                  onChange={(e) => setRegimentalNo(e.target.value.toUpperCase())}
                  placeholder="AS2023SDA010586"
                  required
                  disabled={loading}
                />

                <FormInput
                  label="Cadet Name *"
                  name="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  required
                  disabled={loading}
                />

                <SearchableSelect
                  id="cadet-reg-department"
                  name="department"
                  label="Department"
                  value={department}
                  onChange={setDepartment}
                  options={DEPARTMENT_OPTIONS}
                  placeholder="Type to search department…"
                  otherPlaceholder="Type your department name"
                  required
                  disabled={loading}
                />

                <FormInput
                  label="Email-ID *"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. cadet@gmail.com"
                  required
                  disabled={loading}
                />

                <div className="cadet-form-grid-2">
                  <PasswordRuleField
                    id="field-password"
                    name="password"
                    label="Create Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    openSignal={ruleOpenSignal}
                  />

                  <FormInput
                    label="Confirm Password"
                    name="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    required
                    disabled={loading}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-block btn-lg"
                  disabled={loading}
                >
                  {loading ? 'Sending Verification OTP…' : 'Verify Email & Proceed →'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="cadet-auth-form">
                <FormInput
                  label="Enter 4-Digit Email OTP *"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4-digit code"
                  required
                  disabled={loading}
                />

                {otpExpirySec > 0 ? (
                  <p style={{ fontSize: '0.82rem', color: '#475569', marginTop: '-6px', marginBottom: '14px' }}>
                    Code sent to <strong>{email}</strong> · OTP expires in{' '}
                    <strong style={{ color: otpExpirySec <= 60 ? '#b45309' : '#1a237e', fontVariantNumeric: 'tabular-nums' }}>
                      {formatCountdown(otpExpirySec)}
                    </strong>
                  </p>
                ) : (
                  <p role="alert" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#b91c1c', marginTop: '-6px', marginBottom: '14px' }}>
                    OTP has expired. Please resend OTP.
                  </p>
                )}

                <button
                  type="submit"
                  className="btn btn-primary btn-block btn-lg"
                  disabled={loading || otpExpirySec <= 0}
                >
                  {loading ? 'Verifying & Activating…' : 'Verify OTP & Continue →'}
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', fontSize: '0.86rem' }}>
                  <button
                    type="button"
                    className="switch-link-btn"
                    onClick={() => {
                      setOtpStep(false);
                      setError('');
                      setOtpInfo('');
                    }}
                  >
                    ← Change Email
                  </button>

                  <button
                    type="button"
                    className="switch-link-btn"
                    disabled={resendTimer > 0 || loading}
                    style={{ opacity: resendTimer > 0 ? 0.6 : 1, cursor: resendTimer > 0 ? 'not-allowed' : 'pointer' }}
                    onClick={() => handleSendOtp(null)}
                  >
                    {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )
          ) : (
            /* ── Form: Mode B (Login) ────────────────────────── */
            <form onSubmit={handleLoginSubmit} className="cadet-auth-form">
              <FormInput
                label="Regimental No."
                name="loginIdentifier"
                type="text"
                value={loginIdentifier}
                onChange={(e) => {
                  const v = e.target.value;
                  setLoginIdentifier(v.includes('@') ? v : v.toUpperCase());
                }}
                placeholder="e.g. AS2023SDA010586"
                required
                disabled={loading}
              />

              <FormInput
                label="Password"
                name="loginPassword"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your cadet password"
                required
                disabled={loading}
              />

              <div className="login-forgot-row">
                <Link to={`/forgot-password?unit=${preferredUnit}`} className="forgot-password-link">
                  Forgot Password?
                </Link>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-block btn-lg"
                disabled={loading}
              >
                {loading ? 'Accessing Cadet Profile…' : 'Enter Cadet Room'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
