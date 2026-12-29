import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import { goBackOrFallback } from '../../shared/utils/navigation';
import FormInput from '../../components/FormInput/FormInput';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './LoginPage.css';

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ausLogoError, setAusLogoError] = useState(false);
  const [nccLogoError, setNccLogoError] = useState(false);

  const { login, user: authUser, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Prevent already signed-in users from seeing the login screen on mobile Back swipe
  useEffect(() => {
    if (authLoading || !authUser) return;
    if (authUser.mustChangePassword) {
      navigate('/change-password', { replace: true });
      return;
    }
    navigate('/dashboard', { replace: true });
  }, [authUser, authLoading, navigate]);

  const from = location.state?.from?.pathname || '/dashboard';
  const searchParams = new URLSearchParams(location.search);
  const preferredUnit = searchParams.get('unit');

  // If user visits /login directly without choosing a unit, redirect to the gateway
  useEffect(() => {
    if (!preferredUnit) {
      navigate('/entry-gate', { replace: true });
    }
  }, [preferredUnit, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!identifier.trim() || !password) {
      setError('Please enter both your identifier and password.');
      return;
    }

    setLoading(true);
    try {
      const result = await login(identifier.trim(), password, preferredUnit || '3AB');

      if (result.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else if (
        !result.profileCompleted &&
        result.user?.roles?.includes('ncc-cdt') &&
        !result.user?.roles?.includes('lead_admin') &&
        !result.user?.roles?.includes('cto')
      ) {
        navigate('/onboarding', { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.message;
      if (serverMsg === 'Invalid credentials.' || err.response?.status === 401) {
        setError('Incorrect Admin Identifier or Password. Please recheck your credentials or contact the Unit Care Taker Officer (CTO).');
      } else if (serverMsg?.includes('suspended')) {
        setError('Your admin account has been suspended. Please contact the Directorate CTO.');
      } else {
        setError(serverMsg || 'Authentication failed. Please verify your admin credentials and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const unitName = preferredUnit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

  return (
    <div className="login-page">
      {/* ── Fixed Institutional Topbar with Inverted Pyramid ── */}
      <InstitutionalTopbar unit={preferredUnit} />

      <div className="login-container-body">
        <div className="login-card">
          {/* ── Top Navigation Row: Back Link ──────────────────── */}
          <div className="login-top-nav-row">
            <button
              type="button"
              className="change-battalion-link"
              onClick={() => goBackOrFallback(navigate, '/entry-gate')}
            >
              ← Back
            </button>
          </div>

          {/* ── Admin Door Header ─────────────────────────────── */}
          <div className="login-header">
            <h1>Admin Door</h1>
            <p className="login-unit-subtitle">
              Authorized Administrative &amp; Officer Access • {unitName}
            </p>
          </div>

          {/* ── Interactive Flash-Card Alert ───────────────────── */}
          {error && (
            <div className="login-flash-alert" role="alert">
              <div className="flash-alert-icon">⚠️</div>
              <div className="flash-alert-content">
                <span className="flash-alert-title">Authentication Check Failed</span>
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

          {/* ── Admin Login Form ──────────────────────────────── */}
          <form onSubmit={handleSubmit} className="login-form">
            <FormInput
              label="Admin Identifier / Email"
              name="identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. cto.3ab@ausncc.in or admin@ausncc.in"
              required
              disabled={loading}
            />

            <FormInput
              label="Password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your admin security key"
              required
              disabled={loading}
            />

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg"
              disabled={loading}
            >
              {loading ? 'Unlocking Admin Door…' : 'Enter Admin Door'}
            </button>

            <div style={{ textAlign: 'center', marginTop: '12px' }}>
              <Link
                to={`/forgot-password/admin?unit=${preferredUnit || '3AB'}`}
                style={{ fontSize: '0.84rem', fontWeight: 600, color: '#1a237e', textDecoration: 'none' }}
              >
                Forgot Password?
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
