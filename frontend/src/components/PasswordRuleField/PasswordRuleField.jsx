import { useState, useEffect, useRef } from 'react';
import './PasswordRuleField.css';

export default function PasswordRuleField({
  id = 'field-password',
  name = 'password',
  label = 'Create Password',
  value = '',
  onChange,
  placeholder = 'e.g. Ncc@2026',
  disabled = false,
  required = true,
  inputClassName = 'form-control',
  labelClassName = 'form-label',
  openSignal = 0,
}) {
  const [showRule, setShowRule] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (openSignal > 0) setShowRule(true);
  }, [openSignal]);

  useEffect(() => {
    if (!showRule) return undefined;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setShowRule(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setShowRule(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showRule]);

  return (
    <div className="form-group prf-group" ref={wrapRef}>
      <div className="prf-label-row">
        <label htmlFor={id} className={labelClassName} style={{ marginBottom: 0 }}>
          {label}
          {required && <span className="required">*</span>}
        </label>
        <button
          type="button"
          className="prf-rule-btn"
          aria-expanded={showRule}
          onClick={() => setShowRule((prev) => !prev)}
        >
          Rule
        </button>
      </div>

      <input
        id={id}
        name={name}
        type="password"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={inputClassName}
        required={required}
        disabled={disabled}
      />

      {showRule && (
        <div className="prf-rule-popover" role="dialog" aria-label="Password rules">
          <div className="prf-rule-head">
            <strong>Password Rules</strong>
            <button
              type="button"
              aria-label="Close password rules"
              onClick={() => setShowRule(false)}
            >
              ×
            </button>
          </div>
          <ul>
            <li className={value.length >= 8 ? 'ok' : ''}>Minimum 8 characters</li>
            <li className={/[A-Z]/.test(value) ? 'ok' : ''}>1 uppercase letter (A–Z)</li>
            <li className={/[a-z]/.test(value) ? 'ok' : ''}>1 lowercase letter (a–z)</li>
            <li className={/\d/.test(value) ? 'ok' : ''}>1 number (0–9)</li>
            <li className={/[@_#$!%*&-]/.test(value) ? 'ok' : ''}>1 symbol (@ _ # $ ! % * &amp; -)</li>
            <li className={value && !/[^A-Za-z\d@_#$!%*&-]/.test(value) ? 'ok' : ''}>
              No spaces or other symbols
            </li>
          </ul>
          <div className="prf-rule-ex">
            Example: <code>Ncc@2026</code>
          </div>
        </div>
      )}
    </div>
  );
}
