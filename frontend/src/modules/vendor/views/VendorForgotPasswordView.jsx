import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import vendorApi from '../services/vendorApi';
import { goBackOrFallback } from '../../../shared/utils/navigation';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import './VendorAuthView.css';

export default function VendorForgotPasswordView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit =
    typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  // Stage: 'email' -> 'otp' -> 'reset'
  const [stage, setStage] = useState('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [verifiedVendor, setVerifiedVendor] = useState(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const t = setTimeout(() => setResendTimer((prev) => prev - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setInfo('');
    setSuccess('');

    if (!email.trim()) {
      setError('Please enter your registered Email-ID.');
      return;
    }

    setLoading(true);
    try {
      const res = await vendorApi.sendForgotOtp({ email: email.trim() });
      setStage('otp');
      setOtp('');
      setInfo(res.message || `4-digit OTP sent to ${email.trim()}.`);
      setResendTimer(60);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not find a vendor account with that Email-ID.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!/^\d{4}$/.test(otp.trim())) {
      setError('Please enter the 4-digit OTP sent to your registered Email-ID.');
      return;
    }

    setLoading(true);
    try {
      const res = await vendorApi.verifyForgotOtp({
        email: email.trim(),
        otp: otp.trim(),
      });

      if (res.success && res.data?.resetToken) {
        setResetToken(res.data.resetToken);
        setVerifiedVendor(res.data.vendor);
        setStage('reset');
        setInfo('');
      } else {
        setError(res.message || 'OTP verification failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!newPassword || newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Password and Confirm Password must match.');
      return;
    }

    setLoading(true);
    try {
      const res = await vendorApi.forgotPassword({
        resetToken,
        newPassword,
      });

      if (res.success) {
        const targetUnit = res.unit || verifiedVendor?.unit || selectedUnit;
        setSuccess(res.message || 'Password updated successfully! Redirecting to Vendor Login…');
        setTimeout(() => {
          navigate(`/vendor/login?unit=${targetUnit}`, { replace: true });
        }, 1600);
      } else {
        setError(res.message || 'Failed to reset password.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error during password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vendor-auth-wrapper">
      <InstitutionalTopbar unit={selectedUnit} />

      <main className="vendor-auth-main container">
        <div className="vendor-auth-card">
          <div className="vendor-top-nav-row" style={{ marginBottom: '14px' }}>
            <button
              type="button"
              onClick={() => goBackOrFallback(navigate, `/vendor/login?unit=${selectedUnit}`)}
              className="change-battalion-link"
              style={{ fontSize: '0.82rem', color: '#64748b', textDecoration: 'none', fontWeight: 600 }}
            >
              ← Back
            </button>
          </div>

          <div className="vendor-auth-header">
            <h2>Reset Password</h2>
            <p>
              {stage === 'email' && 'Enter your registered Email-ID to receive a 4-digit verification OTP.'}
              {stage === 'otp' && 'Enter the 4-digit OTP sent to your registered Email-ID.'}
              {stage === 'reset' && 'Email verified. Set a new password for your Vendor account.'}
            </p>
          </div>

          {error && <div className="vendor-auth-alert error">{error}</div>}
          {info && !error && (
            <div
              className="vendor-auth-alert success"
              style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a' }}
            >
              {info}
            </div>
          )}
          {success && (
            <div
              className="vendor-auth-alert success"
              style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46' }}
            >
              {success}
            </div>
          )}

          {stage === 'email' && (
            <form onSubmit={handleSendOtp} className="vendor-auth-form">
              <div className="form-group">
                <label className="form-label">Registered Email-ID *</label>
                <input
                  type="email"
                  name="email"
                  className="form-input"
                  placeholder="Enter your registered vendor email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  disabled={loading}
                />
              </div>

              <button type="submit" className="btn-vendor-primary" disabled={loading}>
                {loading ? 'Sending 4-Digit OTP...' : 'Send 4-Digit OTP'}
              </button>
            </form>
          )}

          {stage === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="vendor-auth-form">
              <div className="form-group">
                <label className="form-label">4-Digit Email OTP *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  className="form-input"
                  placeholder="Enter 4-digit OTP"
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (error) setError('');
                  }}
                  style={{ fontSize: '1.25rem', letterSpacing: '0.45em', textAlign: 'center', fontWeight: 700 }}
                  required
                  autoFocus
                  disabled={loading}
                />
                <small className="form-help-text">
                  Sent to <strong>{email}</strong> (valid for 5 minutes, max 4 attempts).
                </small>
              </div>

              <button type="submit" className="btn-vendor-primary" disabled={loading}>
                {loading ? 'Verifying...' : 'Verify'}
              </button>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '12px',
                  fontSize: '0.86rem',
                }}
              >
                <button
                  type="button"
                  className="vendor-link"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                  onClick={() => {
                    setStage('email');
                    setError('');
                    setInfo('');
                  }}
                >
                  ← Change Email
                </button>

                <button
                  type="button"
                  className="vendor-link"
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: resendTimer > 0 ? 'not-allowed' : 'pointer',
                    padding: 0,
                    opacity: resendTimer > 0 ? 0.6 : 1,
                  }}
                  disabled={resendTimer > 0 || loading}
                  onClick={() => handleSendOtp(null)}
                >
                  {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {stage === 'reset' && (
            <form onSubmit={handleResetPassword} className="vendor-auth-form">
              {verifiedVendor && (
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderLeft: '4px solid #1a237e',
                    borderRadius: '6px',
                    padding: '10px 14px',
                    fontSize: '0.84rem',
                    color: '#1e293b',
                  }}
                >
                  <strong>Verified Vendor:</strong> {verifiedVendor.name} ({verifiedVendor.email})
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Password *</label>
                <input
                  type="password"
                  name="newPassword"
                  className="form-input"
                  placeholder="Enter new password"
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError('');
                  }}
                  disabled={loading || Boolean(success)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Confirm Password *</label>
                <input
                  type="password"
                  name="confirmPassword"
                  className="form-input"
                  placeholder="Re-enter new password"
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError('');
                  }}
                  disabled={loading || Boolean(success)}
                />
              </div>

              <button type="submit" className="btn-vendor-primary" disabled={loading || Boolean(success)}>
                {loading ? 'Updating Password...' : 'Set New Password'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
