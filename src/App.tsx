import { Navigate, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { LiveSupport } from './components/LiveSupport';
import { RequireAuth } from './components/auth/RequireAuth';
import { HomePage } from './pages/HomePage';
import { RulesPage } from './pages/RulesPage';
import { AccountLayout } from './pages/account/AccountLayout';
import { ActivityPage } from './pages/account/ActivityPage';
import { DocumentsPage } from './pages/account/DocumentsPage';
import { NotificationsPage } from './pages/account/NotificationsPage';
import { PrivacyPage } from './pages/account/PrivacyPage';
import { ProfilePage } from './pages/account/ProfilePage';
import { SecurityPage } from './pages/account/SecurityPage';
import { VerificationPage } from './pages/account/VerificationPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminKycPage } from './pages/admin/AdminKycPage';
import { AdminRequestsPage } from './pages/admin/AdminRequestsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminSupportPage } from './pages/admin/AdminSupportPage';
import { AdminAssetsPage } from './pages/admin/AdminAssetsPage';
import { RequireAdmin } from './components/auth/RequireAdmin';
import { RequestsPage } from './pages/account/RequestsPage';

function App() {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-white to-gray-100">
      <Header />

      <main id="main-content" className="flex-1" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route
            path="/account"
            element={
              <RequireAuth>
                <AccountLayout />
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="profile" replace />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="security" element={<SecurityPage />} />
            <Route path="privacy" element={<PrivacyPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="requests" element={<RequestsPage />} />
            <Route path="verification" element={<VerificationPage />} />
            <Route path="documents" element={<DocumentsPage />} />
            <Route path="activity" element={<ActivityPage />} />
          <Route path="*" element={<Navigate to="profile" replace />} />
        </Route>

        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="kyc" element={<AdminKycPage />} />
          <Route path="requests" element={<AdminRequestsPage />} />
          <Route path="support" element={<AdminSupportPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="assets" element={<AdminAssetsPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </main>

      <Footer />
      <LiveSupport />
    </div>
  );
}

export default App;
