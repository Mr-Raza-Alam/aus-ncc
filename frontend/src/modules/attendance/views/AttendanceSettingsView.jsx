import { useState, useEffect, useCallback } from 'react';
import api from '../../../shared/api/axios';
import Loader from '../../../components/Loader/Loader';
import FormInput from '../../../components/FormInput/FormInput';
import './AttendanceSettingsView.css';

export default function AttendanceSettingsView() {
  const [loading, setLoading] = useState(true);
  const [minPercent, setMinPercent] = useState(75);
  const [nerPortalUrl, setNerPortalUrl] = useState('https://nerdashboard.com/');
  const [classDays, setClassDays] = useState(['Wednesday', 'Saturday']);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const fetchSettings = useCallback(async () => {
    try {
      const res = await api.get('/api/attendance/settings');
      const s = res.data.data;
      if (s) {
        setMinPercent(s.minAttendancePercent ?? 75);
        setNerPortalUrl(s.nerPortalUrl || 'https://nerdashboard.com/');
        if (s.classDays) setClassDays(s.classDays);
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMsg('');
    setError('');

    try {
      await api.put('/api/attendance/settings', {
        minAttendancePercent: Number(minPercent),
        nerPortalUrl,
        classDays,
      });
      setMsg('Unit settings saved.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update settings.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loader text="Loading Unit Settings…" />;

  const toggleDay = (day) => {
    setClassDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  return (
    <div className="settings-page">
      <div className="card settings-form-card" style={{ borderTop: '4px solid var(--navy)' }}>
        <div style={{ marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid #e2e8f0' }}>
          <h1 style={{ fontSize: '1.35rem', color: 'var(--navy)', margin: '0 0 4px' }}>Unit Settings</h1>
          <p className="settings-subtext" style={{ margin: 0 }}>
            Attendance threshold, NER portal URL, and routine parade days for your unit.
          </p>
        </div>

        {msg && <div className="alert-box alert-success" style={{ marginBottom: '16px' }}>{msg}</div>}
        {error && <div className="alert-box alert-danger" style={{ marginBottom: '16px' }}>{error}</div>}

        <form onSubmit={handleSubmit} className="settings-form">
          <div className="form-grid-2col">
            <FormInput
              label="Min. Attendance (%)"
              name="minPercent"
              type="number"
              min="1"
              max="100"
              value={minPercent}
              onChange={(e) => setMinPercent(e.target.value)}
              required
            />

            <FormInput
              label="NER Portal URL"
              name="nerPortalUrl"
              type="url"
              value={nerPortalUrl}
              onChange={(e) => setNerPortalUrl(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Class Days</label>
            <div className="days-checkbox-group">
              {DAYS.map((d) => (
                <label key={d} className={`day-checkbox-label ${classDays.includes(d) ? 'checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={classDays.includes(d)}
                    onChange={() => toggleDay(d)}
                  />
                  <span>{d}</span>
                </label>
              ))}
            </div>
            <small style={{ color: 'var(--text-secondary)' }}>
              Selected routine parade days for your unit.
            </small>
          </div>

          <div className="form-submit-row" style={{ marginTop: '8px' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

