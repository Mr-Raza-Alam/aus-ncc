import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import api from '../../shared/api/axios';
import { compressImage, COMPRESSION_PROFILES } from '../../shared/utils/mediaCompressor';
import { DEPARTMENT_OPTIONS, INDIAN_STATE_OPTIONS } from '../../shared/data/academicOptions';
import SearchableSelect from '../../components/SearchableSelect/SearchableSelect';
import './CadetAccountSettingsPage.css';

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const CATEGORIES = ['', 'GEN', 'OBC', 'SC', 'ST', 'MOBC'];

function formatYearLabel(year) {
  const s = String(year ?? '').toLowerCase();
  if (s === '1') return '1st';
  if (s === '2') return '2nd';
  if (s === '3') return '3rd';
  if (s === 'alumni') return 'Alumni';
  return year || '—';
}

function getInitials(name) {
  if (!name) return 'C';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function CadetAccountSettingsPage() {
  const { user, updateUser } = useAuth();
  const fileInputRef = useRef(null);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [banner, setBanner] = useState(null); // { type, message }

  const [form, setForm] = useState({
    department: '',
    phone: '',
    bloodGroup: '',
    category: '',
    state: '',
    buddyNo: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: '',
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (!user) return;
    setForm({
      department: user.department || '',
      phone: user.phone || '',
      bloodGroup: user.bloodGroup || '',
      category: user.category || '',
      state: user.state || '',
      buddyNo: user.buddyNo || '',
      emergencyName: user.emergencyContact?.name || '',
      emergencyRelation: user.emergencyContact?.relation || '',
      emergencyPhone: user.emergencyContact?.phone || '',
    });
  }, [user]);

  const showBanner = (type, message) => {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImage(file, COMPRESSION_PROFILES.ID_PORTRAIT);
      const fd = new FormData();
      fd.append('photo', compressed, compressed.name || 'cadet_photo.jpg');
      const res = await api.post('/users/me/photo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res?.data?.data?.photoUrl) {
        updateUser({ photoUrl: res.data.data.photoUrl });
        showBanner('success', 'Passport photo updated.');
      }
    } catch (err) {
      showBanner('error', err?.response?.data?.message || err.message || 'Could not upload photo.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = {
        department: form.department.trim(),
        phone: form.phone.trim(),
        bloodGroup: form.bloodGroup || undefined,
        category: form.category.trim(),
        state: form.state.trim(),
        buddyNo: form.buddyNo.trim(),
        emergencyContact: {
          name: form.emergencyName.trim(),
          relation: form.emergencyRelation.trim(),
          phone: form.emergencyPhone.trim(),
        },
      };
      const res = await api.put('/users/me/profile', payload);
      if (res?.data?.data) {
        updateUser(res.data.data);
      }
      showBanner('success', 'Personal details saved.');
    } catch (err) {
      showBanner('error', err?.response?.data?.message || err.message || 'Could not save details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      showBanner('error', 'Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 8) {
      showBanner('error', 'New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showBanner('error', 'New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      showBanner('error', 'New password must be different from your current password.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await api.post('/auth/change-password', { currentPassword, newPassword });
      showBanner('success', res.data?.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showBanner('error', err?.response?.data?.message || err.message || 'Could not change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const unitLabel = user?.unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';

  return (
    <div className="cdt-acc-page">
      <div className="cdt-acc-topbar">
        <Link to="/dashboard" className="cdt-acc-back">
          &larr; Back to Dashboard
        </Link>
        <h1>Account &amp; Settings</h1>
        <p>Manage your cadet portrait, personal contact details, and password.</p>
      </div>

      {banner && (
        <div className={`cdt-acc-banner ${banner.type === 'error' ? 'error' : 'success'}`}>
          {banner.message}
        </div>
      )}

      <div className="cdt-acc-grid">
        {/* Card 1: Official Identity & Portrait */}
        <section className="cdt-acc-card">
          <div className="cdt-acc-card-head">
            <h2>Official Identity</h2>
          </div>

          <div className="cdt-acc-photo-row">
            <div className="cdt-acc-avatar">
              {user?.photoUrl ? (
                <img src={user.photoUrl} alt={user.name || 'Cadet'} />
              ) : (
                <span>{getInitials(user?.name)}</span>
              )}
            </div>
            <div className="cdt-acc-photo-meta">
              <div className="cdt-acc-name">{user?.name || 'Cadet'}</div>
              <div className="cdt-acc-sub">{user?.regimentalNo || '—'}</div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                hidden
              />
              <button
                type="button"
                className="cdt-acc-btn-outline"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingPhoto ? 'Uploading…' : user?.photoUrl ? 'Change Photo' : 'Upload Photo'}
              </button>
            </div>
          </div>

          <div className="cdt-acc-meta-grid">
            <div className="cdt-acc-meta-item">
              <span>Unit</span>
              <strong>{unitLabel}</strong>
            </div>
            <div className="cdt-acc-meta-item">
              <span>Year</span>
              <strong>{formatYearLabel(user?.year)}</strong>
            </div>
            <div className="cdt-acc-meta-item">
              <span>Rank</span>
              <strong>{user?.rank || 'Cadet'}</strong>
            </div>
            <div className="cdt-acc-meta-item">
              <span>Wing</span>
              <strong>{user?.gender || (user?.unit === '62AB' ? 'SW' : 'SD')}</strong>
            </div>
            <div className="cdt-acc-meta-item full">
              <span>Email</span>
              <strong>
                {user?.email || 'Not linked'}
                {user?.emailVerified && <em className="cdt-acc-verified">Verified</em>}
              </strong>
            </div>
          </div>
          <p className="cdt-acc-note">
            To correct official fields (Name, Reg. No., Year, Rank, or Unit), please contact your CTO or SUO.
          </p>
        </section>

        {/* Card 2: Editable Personal Details */}
        <section className="cdt-acc-card">
          <div className="cdt-acc-card-head">
            <h2>Personal Details</h2>
          </div>

          <form onSubmit={handleSaveProfile} className="cdt-acc-form">
            <div className="cdt-acc-row-2">
              <SearchableSelect
                id="cdt-acc-department"
                name="department"
                label="Department"
                value={form.department}
                onChange={(val) => setForm((p) => ({ ...p, department: val }))}
                options={DEPARTMENT_OPTIONS}
                placeholder="Type to search department…"
                otherPlaceholder="Type your department name"
                groupClassName="cdt-acc-field"
                labelClassName=""
                inputClassName=""
              />
              <label className="cdt-acc-field">
                <span>Mobile Number</span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="10-digit mobile"
                />
              </label>
            </div>

            <div className="cdt-acc-row-2">
              <label className="cdt-acc-field">
                <span>Blood Group</span>
                <select
                  value={form.bloodGroup}
                  onChange={(e) => setForm((p) => ({ ...p, bloodGroup: e.target.value }))}
                >
                  <option value="">Select</option>
                  {BLOOD_GROUPS.filter(Boolean).map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </label>
              <label className="cdt-acc-field">
                <span>Category</span>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                >
                  <option value="">Select</option>
                  {CATEGORIES.filter(Boolean).map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="cdt-acc-row-2">
              <SearchableSelect
                id="cdt-acc-state"
                name="state"
                label="State"
                value={form.state}
                onChange={(val) => setForm((p) => ({ ...p, state: val }))}
                options={INDIAN_STATE_OPTIONS}
                placeholder="Type to search state…"
                otherPlaceholder="Type your state / UT"
                groupClassName="cdt-acc-field"
                labelClassName=""
                inputClassName=""
              />
              <label className="cdt-acc-field">
                <span>Buddy No.</span>
                <input
                  type="text"
                  value={form.buddyNo}
                  onChange={(e) => setForm((p) => ({ ...p, buddyNo: e.target.value }))}
                  placeholder="Optional"
                />
              </label>
            </div>

            <div className="cdt-acc-divider">Emergency Contact</div>
            <div className="cdt-acc-row-2">
              <label className="cdt-acc-field">
                <span>Contact Name</span>
                <input
                  type="text"
                  value={form.emergencyName}
                  onChange={(e) => setForm((p) => ({ ...p, emergencyName: e.target.value }))}
                  placeholder="Parent / Guardian"
                />
              </label>
              <label className="cdt-acc-field">
                <span>Relation</span>
                <input
                  type="text"
                  value={form.emergencyRelation}
                  onChange={(e) => setForm((p) => ({ ...p, emergencyRelation: e.target.value }))}
                  placeholder="e.g. Father"
                />
              </label>
            </div>
            <label className="cdt-acc-field">
              <span>Emergency Phone</span>
              <input
                type="tel"
                value={form.emergencyPhone}
                onChange={(e) => setForm((p) => ({ ...p, emergencyPhone: e.target.value }))}
                placeholder="10-digit number"
              />
            </label>

            <button type="submit" className="cdt-acc-btn-primary" disabled={savingProfile}>
              {savingProfile ? 'Saving…' : 'Save Details'}
            </button>
          </form>
        </section>

        {/* Card 3: Security — Change Password */}
        <section className="cdt-acc-card cdt-acc-card-full">
          <div className="cdt-acc-card-head">
            <h2>Change Password</h2>
            <button
              type="button"
              className="cdt-acc-toggle-pw"
              onClick={() => setShowPasswords((v) => !v)}
            >
              {showPasswords ? 'Hide' : 'Show'}
            </button>
          </div>

          <form onSubmit={handleChangePassword} className="cdt-acc-pw-grid">
            <label className="cdt-acc-field">
              <span>Current Password</span>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            <label className="cdt-acc-field">
              <span>New Password</span>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                autoComplete="new-password"
              />
            </label>
            <label className="cdt-acc-field">
              <span>Confirm New Password</span>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <div className="cdt-acc-pw-action">
              <button type="submit" className="cdt-acc-btn-primary" disabled={savingPassword}>
                {savingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
