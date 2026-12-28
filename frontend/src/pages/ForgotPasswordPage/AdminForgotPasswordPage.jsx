import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../shared/api/axios';
import { goBackOrFallback } from '../../shared/utils/navigation';
import FormInput from '../../components/FormInput/FormInput';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './ForgotPasswordPage.css';

export default function AdminForgotPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const preferredUnit = searchParams.get('unit') || '3AB';

  const [step, setStep] = useState(1); // 1: email, 2: otp, 3: newPassword
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [officerInfo, setOfficerInfo] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [success, setSuccess] = useState('');

  const backToLogin = `/login?unit=${preferredUnit}`;

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');
    setSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFieldErrors({ email: 'Please enter your registered officer email.' });
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/admin/forgot-password/send-otp', { email: cleanEmail });
      setEmail(cleanEmail);
      setStep(2);
      setSuccess(res.data?.message || `A 4-digit OTP has been sent to ${cleanEmail}.`);
    } catch (err) {
      const data = err.response?.data;
      const msg = data?.message || err.message || 'Could not send OTP.';
      if (data?.field) setFieldErrors({ [data.field]: msg });
      else setGeneralError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');
    setSuccess('');

    const cleanOtp = otp.trim();
    if (!/^\d{4}$/.test(cleanOtp)) {
      setFieldErrors({ otp: 'Please enter the 4-digit numeric OTP.' });
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/admin/forgot-password/verify-otp', {
        email,
        otp: cleanOtp,
      });
      setResetToken(res.data.data.resetToken);
      setOfficerInfo(res.data.data.officer);
      setStep(3);
    } catch (err) {
      const data = err.response?.data;
      const msg = data?.message || err.message || 'OTP verification failed.';
      if (data?.field) setFieldErrors({ [data.field]: msg });
      else setGeneralError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');
    setSuccess('');

    const localErrors = {};
    if (!newPassword || newPassword.length < 8) {
      localErrors.newPassword = 'New password must be at least 8 characters long.';
    }
    if (newPassword !== confirmPassword) {
      localErrors.confirmPassword = 'Passwords do not match.';
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/admin/forgot-password/reset', {
        resetToken,
        newPassword,
      });
      const targetUnit = res.data?.data?.unit || officerInfo?.unit || preferredUnit;
      setSuccess(res.data?.message || 'Password updated! Redirecting to Admin Login…');
      setTimeout(() => {
        navigate(`/login?unit=${targetUnit}`, { replace: true });
      }, 1500);
    } catch (err) {
      const data = err.response?.data;
      const msg = data?.message || err.message || 'Failed to reset password.';
      if (data?.field) setFieldErrors({ [data.field]: msg });
      else setGeneralError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#f8fafc' }}>
      <InstitutionalTopbar unit={preferredUnit} />
      <div className="forgot-pw-page" style={{ flex: 1 }}>
        <div className="forgot-pw-card">
          <div className="forgot-pw-header">
            <h1>Officer Password Reset</h1>
            <p>
              {step === 1 && 'Enter your registered officer email to receive a 4-digit OTP.'}
              {step === 2 && `Enter the 4-digit code emailed to ${email}.`}
              {step === 3 && 'Email verified. Set a strong new password for your officer account.'}
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.78rem',
              paddingBottom: '12px',
              marginBottom: '16px',
              borderBottom: '1px solid #e2e8f0',
              color: '#64748b',
            }}
          >
            <span style={{ fontWeight: step === 1 ? 700 : 500, color: step === 1 ? '#002147' : step > 1 ? '#15803d' : '#64748b' }}>
              1. Email
            </span>
            <span>→</span>
            <span style={{ fontWeight: step === 2 ? 700 : 500, color: step === 2 ? '#002147' : step > 2 ? '#15803d' : '#64748b' }}>
              2. Verify OTP
            </span>
            <span>→</span>
            <span style={{ fontWeight: step === 3 ? 700 : 500, color: step === 3 ? '#002147' : '#64748b' }}>
              3. New Password
            </span>
          </div>

          {generalError && <div className="forgot-pw-alert">{generalError}</div>}
          {success && (
            <div
              className="badge badge-success"
              style={{
                width: '100%',
                padding: '10px',
                textAlign: 'center',
                marginBottom: '16px',
                textTransform: 'none',
                letterSpacing: 'normal',
                fontWeight: 600,
              }}
            >
              {success}
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleSendOtp} className="forgot-pw-form" noValidate>
              <FormInput
                label="Registered Officer Email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                }}
                error={fieldErrors.email}
                placeholder="e.g. cto.3ab@aus.ac.in"
                required
                disabled={loading}
              />
              <button type="submit" className="btn btn-primary forgot-pw-submit" disabled={loading}>
                {loading ? 'Sending OTP…' : 'Send 4-Digit OTP'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleVerifyOtp} className="forgot-pw-form" noValidate>
              <FormInput
                label="4-Digit OTP"
                name="otp"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, '').slice(0, 4));
                  if (fieldErrors.otp) setFieldErrors((p) => ({ ...p, otp: '' }));
                }}
                error={fieldErrors.otp}
                placeholder="Enter 4-digit code"
                required
                disabled={loading}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={loading}
                  onClick={() => {
                    setStep(1);
                    setOtp('');
                    setSuccess('');
                    setGeneralError('');
                    setFieldErrors({});
                  }}
                >
                  Change Email
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={loading}>
                  {loading ? 'Verifying…' : 'Verify OTP'}
                </button>
              </div>
              <button
                type="button"
                className="forgot-pw-back"
                style={{ alignSelf: 'center', marginTop: '4px' }}
                disabled={loading}
                onClick={handleSendOtp}
              >
                Resend OTP
              </button>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleResetPassword} className="forgot-pw-form" noValidate>
              {officerInfo && (
                <div className="forgot-pw-info">
                  <strong>Verified Officer:</strong> {officerInfo.name} ({officerInfo.email})
                </div>
              )}
              <FormInput
                label="New Password"
                name="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: '' }));
                }}
                error={fieldErrors.newPassword}
                placeholder="Minimum 8 characters"
                required
                disabled={loading}
              />
              <FormInput
                label="Confirm New Password"
                name="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
                }}
                error={fieldErrors.confirmPassword}
                placeholder="Re-enter your new password"
                required
                disabled={loading}
              />
              <button type="submit" className="btn btn-primary forgot-pw-submit" disabled={loading}>
                {loading ? 'Updating Password…' : 'Reset Password'}
              </button>
            </form>
          )}

          <div className="forgot-pw-footer">
            <button
              type="button"
              className="forgot-pw-back"
              onClick={() => goBackOrFallback(navigate, backToLogin)}
            >
              ← Back to Admin Login
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
