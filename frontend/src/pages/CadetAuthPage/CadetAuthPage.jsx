import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import FormInput from '../../components/FormInput/FormInput';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './CadetAuthPage.css';

export default function CadetAuthPage() {
  const [authMode, setAuthMode] = useState('register'); // 'register' or 'login'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ausLogoError, setAusLogoError] = useState(false);
  const [nccLogoError, setNccLogoError] = useState(false);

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

  const { login, registerCadet } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const preferredUnit = searchParams.get('unit');
  const initialMode = searchParams.get('mode');

  useEffect(() => {
    if (initialMode === 'login') {
      setAuthMode('login');
    }
  }, [initialMode]);

  // If user visits without selecting battalion, redirect to gateway
  useEffect(() => {
    if (!preferredUnit) {
      navigate('/entry-gate', { replace: true });
    }
  }, [preferredUnit, navigate]);

  const unitDisplayName = preferredUnit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!regimentalNo.trim() || !name.trim() || !password || !confirmPassword) {
      setError('Please fill in all mandatory fields.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await registerCadet({
        regimentalNo: regimentalNo.trim(),
        name: name.trim(),
        department: department.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        unit: preferredUnit || '3AB',
      });

      // After successful registration, proceed immediately to Onboarding
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Cadet registration failed.');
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
          {/* ── Top Navigation Row: Back Link ──────────────────── */}
          <div className="cadet-top-nav-row">
            <Link to="/entry-gate" className="change-battalion-link">
              ← Return to Entry Gate
            </Link>
            <span className="cadet-unit-badge">{unitDisplayName}</span>
          </div>

          {/* ── Mode Toggle Tabs ──────────────────────────────── */}
          <div className="cadet-auth-tabs">
            <button
              type="button"
              className={`cadet-tab-btn ${authMode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setAuthMode('register');
                setError('');
              }}
            >
              1st Time Registration
            </button>
            <button
              type="button"
              className={`cadet-tab-btn ${authMode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setAuthMode('login');
                setError('');
              }}
            >
              Registered Cadet Login
            </button>
          </div>

          {/* ── Header ───────────────────────────────────────── */}
          <div className="cadet-auth-header">
            {authMode === 'register' ? (
              <>
                <h1>Cadet Door Registration</h1>
                <p className="cadet-unit-subtitle">
                  First time visiting? Activate your verified cadet profile in {unitDisplayName}.
                </p>
              </>
            ) : (
              <>
                <h1>Cadet Door Access</h1>
                <p className="cadet-unit-subtitle">
                  Sign in to enter your personal cadet dashboard and training records.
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

          {/* ── Form: Mode A (Registration) ──────────────────── */}
          {authMode === 'register' ? (
            <form onSubmit={handleRegisterSubmit} className="cadet-auth-form">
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

              <FormInput
                label="Department"
                name="department"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Computer Science"
                disabled={loading}
              />

              <FormInput
                label="Email-ID"
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. cadet@gmail.com"
                disabled={loading}
              />

              <div className="cadet-form-grid-2">
                <FormInput
                  label="Password *"
                  name="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password"
                  required
                  disabled={loading}
                />

                <FormInput
                  label="Confirm Password *"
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
                {loading ? 'Activating Cadet Profile…' : 'Enter Cadet Door'}
              </button>

              <div className="cadet-switch-hint">
                Already registered your profile?{' '}
                <button
                  type="button"
                  className="switch-link-btn"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                  }}
                >
                  Sign In via Cadet Door →
                </button>
              </div>
            </form>
          ) : (
            /* ── Form: Mode B (Login) ────────────────────────── */
            <form onSubmit={handleLoginSubmit} className="cadet-auth-form">
              <FormInput
                label="Regimental No. / Registered Email"
                name="loginIdentifier"
                type="text"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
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
                <Link to="/forgot-password" className="forgot-password-link">
                  Forgot Password?
                </Link>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-block btn-lg"
                disabled={loading}
              >
                {loading ? 'Accessing Cadet Profile…' : 'Enter Cadet Door'}
              </button>

              <div className="cadet-switch-hint">
                First time on the portal?{' '}
                <button
                  type="button"
                  className="switch-link-btn"
                  onClick={() => {
                    setAuthMode('register');
                    setError('');
                  }}
                >
                  Register via Cadet Door →
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
