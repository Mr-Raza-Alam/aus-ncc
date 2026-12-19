import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../shared/api/axios';
import { goBackOrFallback } from '../../shared/utils/navigation';
import FormInput from '../../components/FormInput/FormInput';
import './ForgotPasswordPage.css';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const sessionUnit =
    typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const preferredUnit = searchParams.get('unit') || sessionUnit || '';

  // Step 1: Identity Verification
  const [regimentalNo, setRegimentalNo] = useState('');
  const [dob, setDob] = useState('');

  // Step 2: Set New Password (unlocked after verification)
  const [resetToken, setResetToken] = useState('');
  const [verifiedCadet, setVerifiedCadet] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // State & Field-Specific Errors
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [success, setSuccess] = useState('');

  const backToCadetLoginUrl = preferredUnit
    ? `/login/cadet?unit=${preferredUnit}&mode=login`
    : '/login/cadet?mode=login';

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');
    setSuccess('');

    const localErrors = {};
    if (!regimentalNo.trim()) {
      localErrors.regimentalNo = 'Please enter your Regimental No.';
    }
    if (!dob) {
      localErrors.dob = 'Please select your Date of Birth.';
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/auth/forgot-password/verify', {
        regimentalNo: regimentalNo.trim(),
        dob,
        unit: preferredUnit || undefined,
      });

      if (response.data.success && response.data.data?.resetToken) {
        setResetToken(response.data.data.resetToken);
        setVerifiedCadet(response.data.data.cadet);
      } else {
        setGeneralError(response.data.message || 'Verification failed.');
      }
    } catch (err) {
      const serverData = err.response?.data;
      const msg = serverData?.message || err.message || 'Verification failed.';
      if (serverData?.field) {
        setFieldErrors({ [serverData.field]: msg });
      } else {
        setGeneralError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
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
      const response = await api.post('/auth/forgot-password', {
        resetToken,
        newPassword,
      });

      if (response.data.success) {
        const targetUnit = response.data.data?.unit || verifiedCadet?.unit || preferredUnit || '3AB';
        setSuccess(response.data.message || 'Password updated! Redirecting to Cadet Login…');
        setTimeout(() => {
          navigate(`/login/cadet?unit=${targetUnit}&mode=login`, { replace: true });
        }, 1500);
      } else {
        setGeneralError(response.data.message || 'Failed to update password.');
      }
    } catch (err) {
      const serverData = err.response?.data;
      const msg = serverData?.message || err.message || 'Failed to reset password.';
      if (serverData?.field) {
        setFieldErrors({ [serverData.field]: msg });
      } else {
        setGeneralError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forgot-pw-page">
      <div className="forgot-pw-card">
        <div className="forgot-pw-header">
          <h1>Cadet Password Recovery</h1>
          <p>
            {!resetToken
              ? 'Verify your Regimental Number and Date of Birth against unit records.'
              : 'Identity verified. Set a strong new password for your Cadet account.'}
          </p>
        </div>

        {generalError && <div className="forgot-pw-alert">{generalError}</div>}
        {success && (
          <div
            className="badge badge-success"
            style={{ width: '100%', padding: '10px', textAlign: 'center', marginBottom: '16px' }}
          >
            {success}
          </div>
        )}

        {!resetToken ? (
          <form onSubmit={handleVerifySubmit} className="forgot-pw-form" noValidate>
            <FormInput
              label="Regimental No."
              name="regimentalNo"
              type="text"
              value={regimentalNo}
              onChange={(e) => {
                setRegimentalNo(e.target.value.toUpperCase());
                if (fieldErrors.regimentalNo) {
                  setFieldErrors((prev) => ({ ...prev, regimentalNo: '' }));
                }
              }}
              error={fieldErrors.regimentalNo}
              placeholder="e.g. AS2023SDA010586"
              required
              disabled={loading}
            />

            <FormInput
              label="Date of Birth (DOB)"
              name="dob"
              type="date"
              value={dob}
              onChange={(e) => {
                setDob(e.target.value);
                if (fieldErrors.dob) {
                  setFieldErrors((prev) => ({ ...prev, dob: '' }));
                }
              }}
              error={fieldErrors.dob}
              required
              disabled={loading}
            />

            <button
              type="submit"
              className="btn btn-primary forgot-pw-submit"
              disabled={loading}
            >
              {loading ? 'Verifying…' : 'Verify'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetSubmit} className="forgot-pw-form" noValidate>
            {verifiedCadet && (
              <div className="forgot-pw-info">
                <strong>Verified Cadet:</strong> {verifiedCadet.name} ({verifiedCadet.regimentalNo})
              </div>
            )}

            <FormInput
              label="New Password"
              name="newPassword"
              type="password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldErrors.newPassword) {
                  setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                }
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
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }
              }}
              error={fieldErrors.confirmPassword}
              placeholder="Re-enter your new password"
              required
              disabled={loading}
            />

            <button
              type="submit"
              className="btn btn-primary forgot-pw-submit"
              disabled={loading}
            >
              {loading ? 'Updating Password…' : 'Reset Password'}
            </button>
          </form>
        )}

        <div className="forgot-pw-footer">
          <button
            type="button"
            className="forgot-pw-back"
            onClick={() => goBackOrFallback(navigate, backToCadetLoginUrl)}
          >
            ← Back
          </button>
        </div>
      </div>
    </div>
  );
}
