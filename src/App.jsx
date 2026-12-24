import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/ProtectedRoute";
import SessionExpiredModal from "./components/SessionExpiredModal";
import { SocketSyncProvider } from "./store/SocketSyncProvider";
import LoginPage from "./features/auth/LoginPage";
import ProjectManagementPage from "./features/projects/ProjectManagementPage";
import ReportsPage from "./features/reports/ReportsPage";
import RolesPermissionsPage from "./features/roles/RolesPermissionsPage";
import RoleDetailPage from "./features/roles/RoleDetailPage";
import UsersPage from "./features/users/UsersPage";
import UserDetailPage from "./features/users/UserDetailPage";
import VendorsPage from "./features/vendors/VendorsPage";
import VendorDetailPage from "./features/vendors/VendorDetailPage";
import TelecallersPage from "./features/telecallers/TelecallersPage";
import TelecallerDetailPage from "./features/telecallers/TelecallerDetailPage";
import DashboardPage from "./features/dashboard/DashboardPage";
import SettingsPage from "./features/settings/SettingsPage";
import NotificationsPage from "./features/notifications/NotificationsPage";

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <SocketSyncProvider />
          <SessionExpiredModal />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/users" element={<ProtectedRoute moduleKey="users"><UsersPage /></ProtectedRoute>} />
              <Route path="/users/:userId" element={<ProtectedRoute moduleKey="users"><UserDetailPage /></ProtectedRoute>} />
              <Route path="/vendors" element={<ProtectedRoute moduleKey="vendors"><VendorsPage /></ProtectedRoute>} />
              <Route path="/vendors/:vendorId" element={<ProtectedRoute moduleKey="vendors"><VendorDetailPage /></ProtectedRoute>} />
              <Route path="/telecallers" element={<ProtectedRoute moduleKey="telecallers"><TelecallersPage /></ProtectedRoute>} />
              <Route path="/telecallers/:telecallerId" element={<ProtectedRoute moduleKey="telecallers"><TelecallerDetailPage /></ProtectedRoute>} />
              <Route path="/project-management" element={<ProtectedRoute moduleKey="projects"><ProjectManagementPage /></ProtectedRoute>} />
              <Route path="/projects" element={<ProtectedRoute moduleKey="projects"><ProjectManagementPage /></ProtectedRoute>} />
              <Route path="/roles-permissions" element={<ProtectedRoute moduleKey="roles"><RolesPermissionsPage /></ProtectedRoute>} />
              <Route path="/roles-permissions/:roleId" element={<ProtectedRoute moduleKey="roles"><RoleDetailPage /></ProtectedRoute>} />
              <Route path="/reports-analytics" element={<ProtectedRoute moduleKey="reports"><ReportsPage /></ProtectedRoute>} />
              <Route path="/dashboard" element={<ProtectedRoute moduleKey="dashboard"><DashboardPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute moduleKey="settings"><SettingsPage /></ProtectedRoute>} />
              <Route path="/settings/appearance" element={<ProtectedRoute moduleKey="settings"><SettingsPage /></ProtectedRoute>} />
              <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
            </Route>
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
