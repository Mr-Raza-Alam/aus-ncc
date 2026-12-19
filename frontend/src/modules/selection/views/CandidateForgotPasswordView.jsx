import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import selectionApi from '../services/selectionApi';
import { goBackOrFallback } from '../../../shared/utils/navigation';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import Footer from '../../../components/Footer/Footer';
import './CandidateRegisterView.css';

export default function CandidateForgotPasswordView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit =
    typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  // Step 1: Identity Verification
  const [identifier, setIdentifier] = useState('');
  const [dob, setDob] = useState('');

  // Step 2: Set New Password (unlocked after verification)
  const [resetToken, setResetToken] = useState('');
  const [verifiedCandidate, setVerifiedCandidate] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Errors & status
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [success, setSuccess] = useState('');

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');
    setSuccess('');

    const localErrors = {};
    if (!identifier.trim()) {
      localErrors.identifier = 'Please enter your Admission No. or Chest No.';
    }
    if (!dob) {
      localErrors.dob = 'Please select your Date of Birth.';
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.verifyCandidateForgotPassword({
        identifier: identifier.trim(),
        dob,
        unit: selectedUnit,
        cycleYear: '2026-2027',
      });

      if (res.success && res.data?.resetToken) {
        setResetToken(res.data.resetToken);
        setVerifiedCandidate(res.data.candidate);
      } else {
        setGeneralError(res.message || 'Verification failed.');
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
    if (!newPassword || newPassword.length < 6) {
      localErrors.newPassword = 'New password must be at least 6 characters.';
    }
    if (newPassword !== confirmPassword) {
      localErrors.confirmPassword = 'New password and Confirm Password do not match.';
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    try {
      setLoading(true);
      const res = await selectionApi.candidateForgotPassword({
        resetToken,
        newPassword,
      });

      if (res.success) {
        const targetUnit = res.data?.unit || verifiedCandidate?.unit || selectedUnit;
        setSuccess(res.message || 'Password updated! Redirecting to Candidate Login…');
        setTimeout(() => {
          navigate(`/selection/login?unit=${targetUnit}`, { replace: true });
        }, 1500);
      } else {
        setGeneralError(res.message || 'Failed to update password.');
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
    <div className="candidate-page-wrapper">
      <InstitutionalTopbar unit={selectedUnit} />

      <main className="candidate-page-main">
        <div className="candidate-auth-card">
          <div className="candidate-top-nav-row">
            <button
              type="button"
              className="candidate-top-back-link"
              onClick={() => goBackOrFallback(navigate, `/selection/login?unit=${selectedUnit}`)}
            >
              ← Back
            </button>
          </div>

          <div className="candidate-auth-header">
            <h2>Candidate Password Recovery</h2>
            <p className="subtitle">
              {!resetToken
                ? 'Verify your Admission No. (or Chest No.) and Date of Birth.'
                : 'Identity verified. Set a new password for your Candidate account.'}
            </p>
          </div>

          {generalError && <div className="alert-banner error">{generalError}</div>}
          {success && <div className="alert-banner success">{success}</div>}

          {!resetToken ? (
            <form onSubmit={handleVerifySubmit} className="candidate-form" noValidate>
              <div className="form-group">
                <label>Admission No. or Chest No. *</label>
                <input
                  type="text"
                  name="identifier"
                  className={fieldErrors.identifier ? 'candidate-input-error' : ''}
                  placeholder="e.g. 2026010482 or SD-001"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value.toUpperCase());
                    if (fieldErrors.identifier) {
                      setFieldErrors((prev) => ({ ...prev, identifier: '' }));
                    }
                  }}
                  required
                  disabled={loading}
                />
                {fieldErrors.identifier && (
                  <p className="candidate-field-error" role="alert">
                    {fieldErrors.identifier}
                  </p>
                )}
              </div>

              <div className="form-group">
                <label>Date of Birth (DOB) *</label>
                <input
                  type="date"
                  name="dob"
                  className={fieldErrors.dob ? 'candidate-input-error' : ''}
                  value={dob}
                  onChange={(e) => {
                    setDob(e.target.value);
                    if (fieldErrors.dob) {
                      setFieldErrors((prev) => ({ ...prev, dob: '' }));
                    }
                  }}
                  required
                  disabled={loading}
                />
                {fieldErrors.dob && (
                  <p className="candidate-field-error" role="alert">
                    {fieldErrors.dob}
                  </p>
                )}
              </div>

              <button type="submit" className="btn-military-primary" disabled={loading}>
                {loading ? 'Verifying…' : 'Verify'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetSubmit} className="candidate-form" noValidate>
              {verifiedCandidate && (
                <div className="candidate-verified-box">
                  <strong>Verified Applicant:</strong> {verifiedCandidate.name} (
                  {verifiedCandidate.chestNo || verifiedCandidate.admissionNo})
                </div>
              )}

              <div className="form-group">
                <label>New Password *</label>
                <input
                  type="password"
                  name="newPassword"
                  className={fieldErrors.newPassword ? 'candidate-input-error' : ''}
                  placeholder="Minimum 6 characters"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (fieldErrors.newPassword) {
                      setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                    }
                  }}
                  required
                  disabled={loading}
                />
                {fieldErrors.newPassword && (
                  <p className="candidate-field-error" role="alert">
                    {fieldErrors.newPassword}
                  </p>
                )}
              </div>

              <div className="form-group">
                <label>Confirm New Password *</label>
                <input
                  type="password"
                  name="confirmPassword"
                  className={fieldErrors.confirmPassword ? 'candidate-input-error' : ''}
                  placeholder="Re-type new password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (fieldErrors.confirmPassword) {
                      setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                    }
                  }}
                  required
                  disabled={loading}
                />
                {fieldErrors.confirmPassword && (
                  <p className="candidate-field-error" role="alert">
                    {fieldErrors.confirmPassword}
                  </p>
                )}
              </div>

              <button type="submit" className="btn-military-primary" disabled={loading}>
                {loading ? 'Updating Password…' : 'Reset Password'}
              </button>
            </form>
          )}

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
