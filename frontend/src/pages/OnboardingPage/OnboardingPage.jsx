import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext';
import api from '../../shared/api/axios';
import { INDIAN_STATE_OPTIONS } from '../../shared/data/academicOptions';
import FormInput from '../../components/FormInput/FormInput';
import SearchableSelect from '../../components/SearchableSelect/SearchableSelect';
import InstitutionalTopbar from '../../components/Navbar/InstitutionalTopbar';
import './OnboardingPage.css';

const BLOOD_GROUPS = [
  { value: '', label: 'Select Blood Group' },
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
];

const GENDER_OPTIONS = [
  { value: 'SD', label: 'Male (SD)' },
  { value: 'SW', label: 'Female (SW)' },
];

const CATEGORY_OPTIONS = [
  { value: '', label: 'Select Category' },
  { value: 'GEN', label: 'GEN' },
  { value: 'OBC', label: 'OBC' },
  { value: 'EBC', label: 'EBC' },
  { value: 'SC', label: 'SC' },
  { value: 'ST', label: 'ST' },
];

export default function OnboardingPage() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();

  const [gender, setGender] = useState(user?.gender || (user?.unit === '62AB' ? 'SW' : 'SD'));
  const [category, setCategory] = useState(user?.category || '');
  const [state, setState] = useState(user?.state || 'Assam');
  const [phone, setPhone] = useState(user?.phone || '');
  const [guardianPhone, setGuardianPhone] = useState(user?.emergencyContact?.phone || '');
  const [dob, setDob] = useState(user?.dob ? new Date(user.dob).toISOString().split('T')[0] : '');
  const [bloodGroup, setBloodGroup] = useState(user?.bloodGroup || '');
  const [buddyNo, setBuddyNo] = useState(user?.buddyNo || '');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ausLogoError, setAusLogoError] = useState(false);
  const [nccLogoError, setNccLogoError] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!phone.trim() || !guardianPhone.trim() || !dob || !bloodGroup || !category || !state.trim()) {
      setError('Please fill in all mandatory onboarding details.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        gender,
        category,
        state: state.trim(),
        phone: phone.trim(),
        dob,
        bloodGroup,
        buddyNo: buddyNo.trim(),
        emergencyContact: {
          phone: guardianPhone.trim(),
          relation: 'Parent / Guardian',
        },
      };

      const response = await api.put('/users/me/profile', payload);

      if (response.data.success) {
        updateUser(response.data.data);
        navigate('/dashboard', {
          replace: true,
          state: {
            flashMessage:
              'Profile completed! Check your email for your official AUS-NCC Welcome Note & Login Details.',
          },
        });
      } else {
        setError(response.data.message || 'Failed to update profile.');
      }
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || 'An error occurred while saving your onboarding details.'
      );
    } finally {
      setLoading(false);
    }
  };

  const unitDisplayName = user?.unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';

  return (
    <div className="onboarding-page">
      {/* ── Fixed Institutional Topbar with Inverted Pyramid ── */}
      <InstitutionalTopbar unit={user?.unit} />

      <div className="onboarding-container-body">
        <div className="onboarding-card">
          <div className="onboarding-header">
            <h1>Cadet Profile Onboarding</h1>
            <p>
              Welcome to <strong>{unitDisplayName}</strong>. Complete your mandatory personal, contact, and medical details to unlock your personal cadet room.
            </p>
          </div>

          {/* Read-only verification box */}
          <div className="onboarding-meta-box">
            <div className="meta-field">
              <span>Cadet Name</span>
              <strong>{user?.name || 'Cadet'}</strong>
            </div>
            <div className="meta-field">
              <span>Regimental No.</span>
              <strong>{user?.regimentalNo || 'Pending'}</strong>
            </div>
            <div className="meta-field">
              <span>Battalion</span>
              <strong>{unitDisplayName}</strong>
            </div>
            <div className="meta-field">
              <span>Department</span>
              <strong>{user?.department || 'University Student'}</strong>
            </div>
          </div>

          {error && <div className="login-alert">{error}</div>}

          <form onSubmit={handleSubmit} className="onboarding-form">
            <div className="onboarding-section-title">Personal &amp; Demographic Profile</div>

            <div className="form-grid-2">
              <FormInput
                label="Gender / Wing *"
                name="gender"
                type="select"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                options={GENDER_OPTIONS}
                required
                disabled={loading}
              />

              <FormInput
                label="Category *"
                name="category"
                type="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                options={CATEGORY_OPTIONS}
                required
                disabled={loading}
              />
            </div>

            <div className="form-grid-2">
              <SearchableSelect
                id="onboarding-state"
                name="state"
                label="State"
                value={state}
                onChange={setState}
                options={INDIAN_STATE_OPTIONS}
                placeholder="Type to search state…"
                otherPlaceholder="Type your state / UT"
                required
                disabled={loading}
              />

              <FormInput
                label="Date of Birth (DOB) *"
                name="dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="onboarding-section-title">Contact &amp; Emergency Guardian</div>

            <div className="form-grid-2">
              <FormInput
                label="Self-Contact (Personal Mobile) *"
                name="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                required
                disabled={loading}
              />

              <FormInput
                label="Guardian Contact (Parent / Emergency) *"
                name="guardianPhone"
                type="tel"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="Parent / Guardian Mobile No."
                required
                disabled={loading}
              />
            </div>

            <div className="onboarding-section-title">Medical &amp; Cadet Safety</div>

            <div className="form-grid-2">
              <FormInput
                label="Blood Group *"
                name="bloodGroup"
                type="select"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                options={BLOOD_GROUPS}
                required
                disabled={loading}
              />

              <FormInput
                label="Buddy No. (Optional)"
                name="buddyNo"
                type="text"
                value={buddyNo}
                onChange={(e) => setBuddyNo(e.target.value)}
                placeholder="e.g. Buddy Regt / Chest No."
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary onboarding-submit-btn"
              disabled={loading}
            >
              {loading ? 'Saving Profile…' : 'Proceed to Dashboard →'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

