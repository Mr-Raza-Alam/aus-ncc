import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import vendorApi from '../services/vendorApi';
import { goBackOrFallback } from '../../../shared/utils/navigation';
import {
  STRONG_PASSWORD_REGEX,
  PASSWORD_RULE_MESSAGE,
  OTP_VALIDITY_SECONDS,
  formatCountdown,
} from '../../../shared/utils/passwordRule';
import PasswordRuleField from '../../../components/PasswordRuleField/PasswordRuleField';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import './VendorAuthView.css';

export default function VendorRegisterView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit =
    typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const [form, setForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    confirm: '',
  });

  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpInfo, setOtpInfo] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [otpExpirySec, setOtpExpirySec] = useState(0);
  const [ruleOpenSignal, setRuleOpenSignal] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

    if (!form.name.trim() || !form.email.trim() || !form.mobile.trim() || !form.password) {
      setError('Please fill in all mandatory registration fields.');
      return;
    }

    if (form.password !== form.confirm) {
      setError('Password and Confirm Password must match.');
      return;
    }

    if (!STRONG_PASSWORD_REGEX.test(form.password)) {
      setError(PASSWORD_RULE_MESSAGE);
      setRuleOpenSignal((n) => n + 1);
      return;
    }

    setLoading(true);
    try {
      const res = await vendorApi.sendRegisterOtp({
        unit: selectedUnit,
        name: form.name.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
      });
      setOtpStep(true);
      setOtp('');
      setOtpInfo(res.message || `4-digit OTP sent to ${form.email.trim()}.`);
      setResendTimer(60);
      setOtpExpirySec(OTP_VALIDITY_SECONDS);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send verification OTP.');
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

    setLoading(true);
    try {
      const res = await vendorApi.register({
        unit: selectedUnit,
        name: form.name.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        password: form.password,
        otp: otp.trim(),
      });

      if (res.success && res.token) {
        localStorage.setItem('aus_ncc_vendor_token', res.token);
        localStorage.setItem('aus_ncc_vendor_user', JSON.stringify(res.vendor));
        navigate(`/vendor/onboarding?unit=${selectedUnit}`, { replace: true });
      } else {
        setError(res.message || 'Registration failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vendor-auth-wrapper">
      <InstitutionalTopbar unit={selectedUnit} />

      <main className="vendor-auth-main container">
        <div className="vendor-auth-card">
          <div
            className="vendor-top-nav-row"
            style={{
              marginBottom: '14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <button
              type="button"
              onClick={() => goBackOrFallback(navigate, '/entry-gate')}
              className="change-battalion-link"
              style={{ fontSize: '0.82rem', color: '#64748b', textDecoration: 'none', fontWeight: 600 }}
            >
              ← Back
            </button>
            <Link
              to={`/vendor/login?unit=${selectedUnit}`}
              style={{ fontSize: '0.82rem', color: '#1a237e', textDecoration: 'none', fontWeight: 700 }}
            >
              Already Registered? Login →
            </Link>
          </div>

          <div className="vendor-auth-header">
            <h2>Vendor Registration</h2>
            <p>Enroll your establishment as an authorized NCC refreshment partner.</p>
          </div>

          {error && <div className="vendor-auth-alert error">{error}</div>}

          {!otpStep ? (
            <form onSubmit={handleSendOtp} className="vendor-auth-form">
              <div className="form-group">
                <label className="form-label">Name *</label>
                <input
                  type="text"
                  name="name"
                  className="form-input"
                  placeholder="Owner / Manager Name"
                  required
                  value={form.name}
                  onChange={handleChange}
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Email *</label>
                <input
                  type="email"
                  name="email"
                  className="form-input"
                  placeholder="Official Email Address"
                  required
                  value={form.email}
                  onChange={handleChange}
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mobile *</label>
                <input
                  type="tel"
                  name="mobile"
                  className="form-input"
                  placeholder="+91 Mobile Number"
                  required
                  value={form.mobile}
                  onChange={handleChange}
                  disabled={loading}
                />
              </div>

              <div className="form-row-2">
                <PasswordRuleField
                  id="vendor-reg-password"
                  name="password"
                  label="Create Password"
                  value={form.password}
                  onChange={handleChange}
                  disabled={loading}
                  inputClassName="form-input"
                  labelClassName="form-label"
                  openSignal={ruleOpenSignal}
                />

                <div className="form-group">
                  <label className="form-label">Confirm Password *</label>
                  <input
                    type="password"
                    name="confirm"
                    className="form-input"
                    placeholder="Re-enter password"
                    required
                    value={form.confirm}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>
              </div>

              <button type="submit" className="btn-vendor-primary" disabled={loading}>
                {loading ? 'Sending Verification OTP...' : 'Verify Email & Proceed →'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyAndRegister} className="vendor-auth-form">
              {otpInfo && (
                <div
                  className="vendor-auth-alert success"
                  style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46' }}
                >
                  {otpInfo}
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Enter 4-Digit Email OTP *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  className="form-input"
                  placeholder="Enter 4-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  style={{ fontSize: '1.25rem', letterSpacing: '0.45em', textAlign: 'center', fontWeight: 700 }}
                  required
                  autoFocus
                  disabled={loading}
                />
                {otpExpirySec > 0 ? (
                  <small className="form-help-text">
                    Code sent to <strong>{form.email}</strong> · OTP expires in{' '}
                    <strong style={{ color: otpExpirySec <= 60 ? '#b45309' : '#1a237e', fontVariantNumeric: 'tabular-nums' }}>
                      {formatCountdown(otpExpirySec)}
                    </strong>
                  </small>
                ) : (
                  <small role="alert" className="form-help-text" style={{ color: '#b91c1c', fontWeight: 600 }}>
                    OTP has expired. Please resend OTP.
                  </small>
                )}
              </div>

              <button type="submit" className="btn-vendor-primary" disabled={loading || otpExpirySec <= 0}>
                {loading ? 'Verifying & Registering...' : 'Verify OTP & Continue →'}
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
                    setOtpStep(false);
                    setError('');
                    setOtpInfo('');
                  }}
                >
                  ← Edit Details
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
        </div>
      </main>
    </div>
  );
}
