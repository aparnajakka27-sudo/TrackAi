import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ConfigBanner } from './components/ConfigBanner';
import { AppShell } from './components/AppShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import {
  ForgotPasswordPage,
  LoginPage,
  ProfilePage,
  ResetPasswordPage,
  SignupPage,
} from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { MyReportsPage } from './pages/MyReportsPage';
import { ReportLostPage } from './pages/ReportLostPage';
import { ReportFoundPage } from './pages/ReportFoundPage';
import { ExplorerPage } from './pages/ExplorerPage';
import { VisionLabPage } from './pages/VisionLabPage';
import { MatchDetailPage, MatchesListPage } from './pages/MatchesPage';
import { VerificationPage, VerificationsListPage } from './pages/VerificationPage';
import { MessagesPage } from './pages/MessagesPage';
import { RecoveriesPage } from './pages/RecoveriesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AdminPage } from './pages/AdminPage';

function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <ConfigBanner />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

function DualLayoutRoute({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  if (session) {
    return <AppShell>{children}</AppShell>;
  }
  return <PublicLayout>{children}</PublicLayout>;
}

function WorkspaceRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  return (
    <ProtectedRoute requireAdmin={requireAdmin}>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicLayout>
            <LandingPage />
          </PublicLayout>
        }
      />
      <Route
        path="/explorer"
        element={
          <DualLayoutRoute>
            <ExplorerPage />
          </DualLayoutRoute>
        }
      />
      <Route
        path="/vision-lab"
        element={
          <DualLayoutRoute>
            <VisionLabPage />
          </DualLayoutRoute>
        }
      />
      <Route
        path="/login"
        element={
          <PublicLayout>
            <LoginPage />
          </PublicLayout>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicLayout>
            <SignupPage />
          </PublicLayout>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <PublicLayout>
            <ForgotPasswordPage />
          </PublicLayout>
        }
      />
      <Route
        path="/reset-password"
        element={
          <PublicLayout>
            <ResetPasswordPage />
          </PublicLayout>
        }
      />

      <Route
        path="/dashboard"
        element={
          <WorkspaceRoute>
            <DashboardPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/my-reports"
        element={
          <WorkspaceRoute>
            <MyReportsPage mode="all" />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/my-lost"
        element={
          <WorkspaceRoute>
            <MyReportsPage mode="lost" />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/my-found"
        element={
          <WorkspaceRoute>
            <MyReportsPage mode="found" />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <WorkspaceRoute>
            <ProfilePage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/report-lost"
        element={
          <WorkspaceRoute>
            <ReportLostPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/report-lost/:id/edit"
        element={
          <WorkspaceRoute>
            <ReportLostPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/report-found"
        element={
          <WorkspaceRoute>
            <ReportFoundPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/report-found/:id/edit"
        element={
          <WorkspaceRoute>
            <ReportFoundPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/matches"
        element={
          <WorkspaceRoute>
            <MatchesListPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/matches/:id"
        element={
          <WorkspaceRoute>
            <MatchDetailPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/verifications"
        element={
          <WorkspaceRoute>
            <VerificationsListPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/verification/:id"
        element={
          <WorkspaceRoute>
            <VerificationPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/messages"
        element={
          <WorkspaceRoute>
            <MessagesPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/messages/:conversationId"
        element={
          <WorkspaceRoute>
            <MessagesPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/recoveries"
        element={
          <WorkspaceRoute>
            <RecoveriesPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <WorkspaceRoute>
            <NotificationsPage />
          </WorkspaceRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <WorkspaceRoute requireAdmin>
            <AdminPage />
          </WorkspaceRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
