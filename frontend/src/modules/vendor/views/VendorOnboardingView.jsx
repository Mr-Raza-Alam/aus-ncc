import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import vendorApi from '../services/vendorApi';
import { compressImage, COMPRESSION_PROFILES } from '../../../shared/utils/mediaCompressor';
import InstitutionalTopbar from '../../../components/Navbar/InstitutionalTopbar';
import Footer from '../../../components/Footer/Footer';
import './VendorAuthView.css';

export default function VendorOnboardingView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryUnit = searchParams.get('unit');
  const sessionUnit = typeof window !== 'undefined' ? sessionStorage.getItem('aus_ncc_selected_unit') : null;
  const selectedUnit = queryUnit === '62AB' || sessionUnit === '62AB' ? '62AB' : '3AB';

  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('aus_ncc_vendor_user') || '{}');
    } catch {
      return {};
    }
  })();

  const [form, setForm] = useState({
    canteen: storedUser.canteen || '',
    registration: storedUser.registration || '',
    address: storedUser.address || '',
    aadhaarProofUrl: '',
    account: '',
    ifsc: '',
    bank: '',
  });

  const [fileName, setFileName] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    // If image, apply standard compression
    if (file.type.startsWith('image/')) {
      setCompressing(true);
      try {
        const compressedBase64 = await compressImage(file, COMPRESSION_PROFILES.DOCUMENT_SCAN);
        setForm(prev => ({ ...prev, aadhaarProofUrl: compressedBase64 }));
      } catch (err) {
        console.error('Compression fallback:', err);
        // Fallback to simple FileReader
        const reader = new FileReader();
        reader.onload = (event) => {
          setForm(prev => ({ ...prev, aadhaarProofUrl: event.target.result }));
        };
        reader.readAsDataURL(file);
      } finally {
        setCompressing(false);
      }
    } else {
      // PDF or Doc fallback
      const reader = new FileReader();
      reader.onload = (event) => {
        setForm(prev => ({ ...prev, aadhaarProofUrl: event.target.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await vendorApi.onboard({
        vendorId: storedUser.id,
        canteen: form.canteen,
        registration: form.registration,
        address: form.address,
        aadhaarNo: form.aadhaarNo,
        aadhaarProofUrl: form.aadhaarProofUrl,
        account: form.account,
        ifsc: form.ifsc,
        bank: form.bank,
      });

      if (res.success) {
        const updatedUser = { ...storedUser, ...res.vendor, isOnboarded: true };
        localStorage.setItem('aus_ncc_vendor_user', JSON.stringify(updatedUser));
        navigate(`/vendor/dashboard?unit=${selectedUnit}`, {
          state: {
            flashMessage: 'Profile completed! Check your email for your official AUS-NCC Vendor Welcome Note.',
          },
        });
      } else {
        setError(res.message || 'Onboarding update failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error during onboarding.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vendor-auth-wrapper">
      <InstitutionalTopbar />

      <main className="vendor-auth-main container">
        <div className="vendor-auth-card vendor-onboarding-card">
          <div className="vendor-auth-header">
            <h2>Vendor Onboarding</h2>
            <p>Complete official refreshment establishment demography and payment settlement details.</p>
          </div>

          {error && <div className="vendor-auth-alert error">{error}</div>}

          <form onSubmit={handleSubmit} className="vendor-auth-form">
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label">Canteen *</label>
                <input
                  type="text"
                  name="canteen"
                  className="form-input"
                  placeholder="Canteen / Establishment Name"
                  required
                  value={form.canteen}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Registration *</label>
                <input
                  type="text"
                  name="registration"
                  className="form-input"
                  placeholder="Trade License / Shop Reg No."
                  required
                  value={form.registration}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Address *</label>
              <input
                type="text"
                name="address"
                className="form-input"
                placeholder="AU Main Gate, Commercial Complex, Silchar"
                required
                value={form.address}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Aadhaar *</label>
              <input
                type="text"
                name="aadhaarNo"
                className="form-input"
                placeholder="12-digit Aadhaar Number"
                required
                maxLength="14"
                value={form.aadhaarNo || ''}
                onChange={handleChange}
                style={{ marginBottom: '8px' }}
              />
              <div className="file-upload-box">
                <input
                  type="file"
                  id="aadhaar-upload"
                  accept=".pdf,image/*"
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                  required={!form.aadhaarProofUrl}
                />
                <label htmlFor="aadhaar-upload" className="file-upload-label">
                  {compressing ? 'Compressing Proof...' : fileName ? `✓ ${fileName}` : 'Upload Aadhaar Card (PDF / Image)'}
                </label>
              </div>
              <small className="form-help-text">Standard compression is applied to ensure compliance.</small>
            </div>

            <div className="form-row-3">
              <div className="form-group">
                <label className="form-label">Account *</label>
                <input
                  type="text"
                  name="account"
                  className="form-input"
                  placeholder="Account Number"
                  required
                  value={form.account}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label className="form-label">IFSC *</label>
                <input
                  type="text"
                  name="ifsc"
                  className="form-input"
                  placeholder="SBIN0000123"
                  required
                  value={form.ifsc}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Bank *</label>
                <input
                  type="text"
                  name="bank"
                  className="form-input"
                  placeholder="SBI, AU Branch"
                  required
                  value={form.bank}
                  onChange={handleChange}
                />
              </div>
            </div>

            <button type="submit" className="btn-vendor-primary" disabled={loading || compressing}>
              {loading ? 'Submitting...' : 'Enter Vendor Room →'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
