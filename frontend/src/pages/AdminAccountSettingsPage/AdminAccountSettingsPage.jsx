import { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import { PORTAL_SERVICES } from '../../shared/auth/permissions';
import api from '../../shared/api/axios';
import adminsApi from '../AdminVendorManagement/adminsApi';
import { compressImage, COMPRESSION_PROFILES } from '../../shared/utils/mediaCompressor';
import './AdminAccountSettingsPage.css';

const ROLE_LABELS = {
  lead_admin: 'Lead Administrator',
  cto: 'Care Taker Officer (CTO)',
  suo: 'Senior Under Officer (SUO)',
  assistant: 'Assistant In-charge',
};

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function AdminAccountSettingsPage() {
  const { user, updateUser, hasServiceAccess } = useAuth();
  const location = useLocation();
  const fileInputRef = useRef(null);
  const servicesSectionRef = useRef(null);

  const [name, setName] = useState(user?.name || '');
  const [designation, setDesignation] = useState(user?.designation || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [banner, setBanner] = useState(null); // { type, message }

  useEffect(() => {
    setName(user?.name || '');
    setDesignation(user?.designation || '');
  }, [user?.name, user?.designation]);

  useEffect(() => {
    if (location.hash === '#services' && servicesSectionRef.current) {
      servicesSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const showBanner = (type, message) => {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const roleKey = user?.roles?.includes('lead_admin')
    ? 'lead_admin'
    : user?.roles?.includes('cto')
    ? 'cto'
    : user?.roles?.includes('suo')
    ? 'suo'
    : 'assistant';

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImage(file, COMPRESSION_PROFILES.ID_PORTRAIT);
      const res = await adminsApi.uploadMyPhoto(compressed);
      if (res?.data?.photoUrl) {
        updateUser({ photoUrl: res.data.photoUrl });
        showBanner('success', 'Profile photo updated.');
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
    if (!name.trim()) {
      showBanner('error', 'Name cannot be empty.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await adminsApi.updateMyProfile({
        name: name.trim(),
        designation: designation.trim(),
      });
      if (res?.data) {
        updateUser({ name: res.data.name, designation: res.data.designation });
      }
      showBanner('success', res?.message || 'Account profile saved.');
    } catch (err) {
      showBanner('error', err?.response?.data?.message || err.message || 'Could not save profile.');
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

  return (
    <div className="admin-account-page">
      <div className="admin-account-header">
        <h1>Account &amp; Settings</h1>
        <p>Manage your officer profile photo, display details, allotted services, and password.</p>
      </div>

      {banner && (
        <div className={`admin-account-banner ${banner.type === 'error' ? 'error' : 'success'}`}>
          {banner.message}
        </div>
      )}

      <div className="admin-account-grid">
        {/* Left: Profile Photo + Account Details */}
        <div className="admin-account-card">
          <div className="admin-account-card-head">
            <h2>Profile Details</h2>
          </div>

          <div className="admin-account-photo-row">
            <div className="admin-account-avatar">
              {user?.photoUrl ? (
                <img src={user.photoUrl} alt={user?.name || 'Officer'} />
              ) : (
                <span>{getInitials(user?.name)}</span>
              )}
            </div>
            <div className="admin-account-photo-meta">
              <div className="admin-account-photo-name">{user?.name || 'Officer'}</div>
              <div className="admin-account-photo-role">{ROLE_LABELS[roleKey] || 'Officer'}</div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handlePhotoChange}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingPhoto ? 'Uploading…' : user?.photoUrl ? 'Change Photo' : 'Upload Photo'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="admin-account-form">
            <div className="admin-account-field">
              <label htmlFor="acctName">Full Name</label>
              <input
                id="acctName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="admin-account-field">
              <label htmlFor="acctDesig">Designation</label>
              <input
                id="acctDesig"
                type="text"
                value={designation}
                placeholder="e.g. Caretaker Officer (CTO)"
                onChange={(e) => setDesignation(e.target.value)}
              />
            </div>

            <div className="admin-account-meta-grid">
              <div className="admin-account-readonly">
                <span>Email</span>
                <strong>{user?.email || '—'}</strong>
              </div>
              <div className="admin-account-readonly">
                <span>Role</span>
                <strong>{ROLE_LABELS[roleKey] || 'Officer'}</strong>
              </div>
            </div>

            <div className="admin-account-actions">
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? 'Saving…' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Password + Allotted Services */}
        <div className="admin-account-col">
          <div className="admin-account-card">
            <div className="admin-account-card-head">
              <h2>Change Password</h2>
            </div>
            <form onSubmit={handleChangePassword} className="admin-account-form">
              <div className="admin-account-field">
                <label htmlFor="curPw">Current Password</label>
                <input
                  id="curPw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="admin-account-field">
                <label htmlFor="newPw">New Password</label>
                <input
                  id="newPw"
                  type="password"
                  value={newPassword}
                  placeholder="Minimum 8 characters"
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="admin-account-field">
                <label htmlFor="cnfPw">Confirm New Password</label>
                <input
                  id="cnfPw"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <div className="admin-account-actions">
                <button type="submit" className="btn btn-primary" disabled={savingPassword}>
                  {savingPassword ? 'Updating…' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>

          <div className="admin-account-card" id="services" ref={servicesSectionRef}>
            <div className="admin-account-card-head">
              <h2>Allotted Services</h2>
              <span className="admin-account-readonly-tag">Read-Only</span>
            </div>
            <div className="admin-services-list">
              {PORTAL_SERVICES.map((svc) => {
                const granted = hasServiceAccess(svc.key);
                return (
                  <div key={svc.key} className={`admin-service-row ${granted ? '' : 'locked'}`}>
                    <div>
                      <div className="admin-service-name">{svc.label}</div>
                      <div className="admin-service-scope">{svc.scope}</div>
                    </div>
                    <span className={`admin-service-status ${granted ? 'on' : 'off'}`}>
                      {granted ? 'Allowed' : 'Restricted'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
