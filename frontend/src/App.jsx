import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import UploadDocumentPage from './pages/UploadDocumentPage.jsx';
import MyDocumentsPage from './pages/MyDocumentsPage.jsx';
import SharedWithMePage from './pages/SharedWithMePage.jsx';
import SharedByMePage from './pages/SharedByMePage.jsx';
import DocumentPreviewPage from './pages/DocumentPreviewPage.jsx';
import AuditLogsPage from './pages/AuditLogsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/upload" element={<UploadDocumentPage />} />
            <Route path="/my-documents" element={<MyDocumentsPage />} />
            <Route path="/shared-with-me" element={<SharedWithMePage />} />
            <Route path="/shared-by-me" element={<SharedByMePage />} />
            <Route path="/documents/:id" element={<DocumentPreviewPage />} />
            <Route path="/audit-logs" element={<AuditLogsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="/index.html" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
      <ToastContainer position="bottom-right" autoClose={3500} theme="dark" />
    </AuthProvider>
  );
}
