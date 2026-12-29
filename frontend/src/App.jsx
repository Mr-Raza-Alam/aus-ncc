import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider } from './shared/auth/AuthContext';
import { PrivateRoute, RoleRoute } from './shared/auth/RouteGuard';
import Layout from './components/Layout/Layout';

import LandingPage from './pages/LandingPage/LandingPage';
import QuickLinksPage from './pages/QuickLinksPage/QuickLinksPage';
import UnitDetailPage from './pages/UnitDetailPage/UnitDetailPage';
import LegalPage from './pages/LegalPage/LegalPage';
import SelectUnitPage from './pages/SelectUnitPage/SelectUnitPage';
import LoginPage from './pages/LoginPage/LoginPage';
import CadetAuthPage from './pages/CadetAuthPage/CadetAuthPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage/ForgotPasswordPage';
import AdminForgotPasswordPage from './pages/ForgotPasswordPage/AdminForgotPasswordPage';
import ChangePasswordPage from './pages/ChangePasswordPage/ChangePasswordPage';
import OnboardingPage from './pages/OnboardingPage/OnboardingPage';
import DashboardPage from './pages/DashboardPage/DashboardPage';
import CentralCadetDirectory from './pages/CentralCadetDirectory/CentralCadetDirectory';
import AdminVendorManagementView from './pages/AdminVendorManagement/AdminVendorManagementView';
import AdminAccountSettingsPage from './pages/AdminAccountSettingsPage/AdminAccountSettingsPage';
import CadetAccountSettingsPage from './pages/CadetAccountSettingsPage/CadetAccountSettingsPage';

import AttendanceModule from './modules/attendance';
import OfficerSessionView from './modules/attendance/views/OfficerSessionView';
import CadetRosterView from './modules/attendance/views/CadetRosterView';
import AttendanceReportsView from './modules/attendance/views/AttendanceReportsView';
import RefreshmentLedgerView from './modules/attendance/views/RefreshmentLedgerView';
import YearlyPromotionView from './modules/attendance/views/YearlyPromotionView';
import AttendanceSettingsView from './modules/attendance/views/AttendanceSettingsView';
import LearningModule from './modules/learning';
import EventsModule from './modules/events';
import GalleryManagementView from './modules/gallery/views/GalleryManagementView';
import SelectionModule from './modules/selection';
import CandidateSelectUnitPage from './pages/CandidateSelectUnitPage/CandidateSelectUnitPage';
import CandidateRegisterView from './modules/selection/views/CandidateRegisterView';
import CandidateLoginView from './modules/selection/views/CandidateLoginView';
import CandidateForgotPasswordView from './modules/selection/views/CandidateForgotPasswordView';
import CandidateOnboardingView from './modules/selection/views/CandidateOnboardingView';
import CandidateDashboardView from './modules/selection/views/CandidateDashboardView';
import VendorRegisterView from './modules/vendor/views/VendorRegisterView';
import VendorLoginView from './modules/vendor/views/VendorLoginView';
import VendorForgotPasswordView from './modules/vendor/views/VendorForgotPasswordView';
import VendorOnboardingView from './modules/vendor/views/VendorOnboardingView';
import VendorDashboardView from './modules/vendor/views/VendorDashboardView';

function NotFound() {
  return (
    <div style={{ padding: '60px 24px', textAlign: 'center' }}>
      <h1 style={{ fontSize: '3rem', color: 'var(--navy)' }}>404</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        The page you are looking for does not exist.
      </p>
      <Link to="/" className="btn btn-primary">
        Go to Home
      </Link>
    </div>
  );
}

function PlaceholderPage({ title, description, badge }) {
  return (
    <div className="card" style={{ marginTop: '24px', textAlign: 'center', padding: '48px 24px' }}>
      <h2 style={{ color: 'var(--navy)', marginBottom: '8px' }}>{title}</h2>
      <p style={{ color: 'var(--text-secondary)', maxWidth: '500px', margin: '0 auto 24px' }}>
        {description}
      </p>
      <div className="badge badge-warning" style={{ display: 'inline-block', padding: '6px 16px' }}>
        {badge || 'Under Construction - Phase 1'}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/entry-gate" element={<SelectUnitPage />} />
          <Route path="/quick-links" element={<QuickLinksPage />} />
          <Route path="/unit/:unitId" element={<UnitDetailPage />} />
          <Route path="/privacy-policy" element={<LegalPage type="privacy" />} />
          <Route path="/terms-conditions" element={<LegalPage type="terms" />} />
          <Route path="/login/select-unit" element={<SelectUnitPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/cadet" element={<CadetAuthPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/forgot-password/admin" element={<AdminForgotPasswordPage />} />

          {/* Candidate 1st-Year Enrollment Portal Routes */}
          <Route path="/selection/select-unit" element={<CandidateSelectUnitPage />} />
          <Route path="/selection/register" element={<CandidateRegisterView />} />
          <Route path="/selection/login" element={<CandidateLoginView />} />
          <Route path="/selection/forgot-password" element={<CandidateForgotPasswordView />} />
          <Route path="/selection/onboarding" element={<CandidateOnboardingView />} />
          <Route path="/selection/dashboard" element={<CandidateDashboardView />} />

          {/* Vendor Refreshment & Billing Portal Routes */}
          <Route path="/vendor/register" element={<VendorRegisterView />} />
          <Route path="/vendor/login" element={<VendorLoginView />} />
          <Route path="/vendor/forgot-password" element={<VendorForgotPasswordView />} />
          <Route path="/vendor/onboarding" element={<VendorOnboardingView />} />
          <Route path="/vendor/dashboard" element={<VendorDashboardView />} />

          {/* Forced Security & Onboarding Routes */}
          <Route
            path="/change-password"
            element={
              <PrivateRoute>
                <ChangePasswordPage />
              </PrivateRoute>
            }
          />
          <Route
            path="/onboarding"
            element={
              <PrivateRoute>
                <OnboardingPage />
              </PrivateRoute>
            }
          />

          {/* Authenticated Dashboard Shell Routes */}
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <Layout>
                  <DashboardPage />
                </Layout>
              </PrivateRoute>
            }
          />

          {/* Attendance Board Service Routes */}
          <Route
            path="/dashboard/attendance"
            element={
              <PrivateRoute>
                <Layout>
                  <AttendanceModule />
                </Layout>
              </PrivateRoute>
            }
          />

          <Route
            path="/dashboard/attendance/session"
            element={
              <PrivateRoute>
                <Layout>
                  <OfficerSessionView />
                </Layout>
              </PrivateRoute>
            }
          />

          {/* Central Cadet Directory (Master Personnel Hub) */}
          <Route
            path="/dashboard/cadets"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} service="cadets">
                <Layout>
                  <CentralCadetDirectory />
                </Layout>
              </RoleRoute>
            }
          />
          <Route
            path="/dashboard/roster"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} service="cadets">
                <Layout>
                  <CentralCadetDirectory />
                </Layout>
              </RoleRoute>
            }
          />
          <Route
            path="/dashboard/attendance/roster"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} services={['cadets', 'attendance']}>
                <Layout>
                  <CadetRosterView />
                </Layout>
              </RoleRoute>
            }
          />

          <Route
            path="/dashboard/refreshment"
            element={
              <PrivateRoute>
                <Layout>
                  <RefreshmentLedgerView />
                </Layout>
              </PrivateRoute>
            }
          />
          <Route
            path="/dashboard/attendance/refreshment"
            element={
              <PrivateRoute>
                <Layout>
                  <RefreshmentLedgerView />
                </Layout>
              </PrivateRoute>
            }
          />

          <Route
            path="/dashboard/reports"
            element={
              <PrivateRoute>
                <Layout>
                  <AttendanceReportsView />
                </Layout>
              </PrivateRoute>
            }
          />
          <Route
            path="/dashboard/attendance/reports"
            element={
              <PrivateRoute>
                <Layout>
                  <AttendanceReportsView />
                </Layout>
              </PrivateRoute>
            }
          />

          <Route
            path="/dashboard/attendance/promote"
            element={
              <RoleRoute roles={['lead_admin', 'cto']}>
                <Layout>
                  <YearlyPromotionView />
                </Layout>
              </RoleRoute>
            }
          />

          <Route
            path="/dashboard/settings"
            element={
              <RoleRoute roles={['lead_admin', 'cto']}>
                <Layout>
                  <AttendanceSettingsView />
                </Layout>
              </RoleRoute>
            }
          />
          <Route
            path="/dashboard/attendance/settings"
            element={
              <RoleRoute roles={['lead_admin', 'cto']}>
                <Layout>
                  <AttendanceSettingsView />
                </Layout>
              </RoleRoute>
            }
          />

          <Route
            path="/dashboard/users"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo']}>
                <Layout>
                  <AdminVendorManagementView />
                </Layout>
              </RoleRoute>
            }
          />
          <Route
            path="/dashboard/account"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']}>
                <Layout>
                  <AdminAccountSettingsPage />
                </Layout>
              </RoleRoute>
            }
          />
          <Route
            path="/dashboard/cadet/account"
            element={
              <RoleRoute roles={['ncc-cdt', 'assistant']}>
                <Layout>
                  <CadetAccountSettingsPage />
                </Layout>
              </RoleRoute>
            }
          />

          {/* Service Pillar 02: Learning & Certificate Prep */}
          <Route
            path="/dashboard/learning"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} service="learning">
                <Layout>
                  <LearningModule />
                </Layout>
              </RoleRoute>
            }
          />

          {/* Gallery & Public Showcase (Left Sidebar Only) */}
          <Route
            path="/admin/gallery"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} service="gallery">
                <Layout>
                  <GalleryManagementView />
                </Layout>
              </RoleRoute>
            }
          />

          {/* Service Pillar 03: Events & Camp Management */}
          <Route
            path="/dashboard/events"
            element={
              <PrivateRoute>
                <Layout>
                  <EventsModule />
                </Layout>
              </PrivateRoute>
            }
          />
          <Route
            path="/dashboard/camps"
            element={
              <PrivateRoute>
                <Layout>
                  <EventsModule />
                </Layout>
              </PrivateRoute>
            }
          />

          {/* Service Pillar 04: Cadet Selection & Intake */}
          <Route
            path="/dashboard/selection"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} service="selection">
                <Layout>
                  <SelectionModule defaultWorkflow="intake" />
                </Layout>
              </RoleRoute>
            }
          />
          <Route
            path="/dashboard/selection/intake"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} service="selection">
                <Layout>
                  <SelectionModule defaultWorkflow="intake" />
                </Layout>
              </RoleRoute>
            }
          />
          <Route
            path="/dashboard/selection/rank"
            element={
              <RoleRoute roles={['lead_admin', 'cto', 'suo', 'assistant']} service="selection">
                <Layout>
                  <SelectionModule defaultWorkflow="rank" />
                </Layout>
              </RoleRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
