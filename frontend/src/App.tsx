import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TeamProvider } from './context/TeamContext';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const FormDesignerPage = lazy(() => import('./pages/FormDesignerPage'));
const PublicFormPage = lazy(() => import('./pages/PublicFormPage'));
const DataManagementPage = lazy(() => import('./pages/DataManagementPage'));
const SubmissionDetailPage = lazy(() => import('./pages/SubmissionDetailPage'));
const TeamManagementPage = lazy(() => import('./pages/TeamManagementPage'));

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();

  if (state.isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!state.isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen bg-gray-50">
    <div className="text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
      <p className="text-gray-500">加载中...</p>
    </div>
  </div>
);

function AppContent() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/form/:formId" element={<PublicFormPage />} />

        <Route
          path="/"
          element={
            <PrivateRoute>
              <TeamProvider>
                <HomePage />
              </TeamProvider>
            </PrivateRoute>
          }
        />

        <Route
          path="/forms/:formId/design"
          element={
            <PrivateRoute>
              <FormDesignerPage />
            </PrivateRoute>
          }
        />

        <Route
          path="/forms/:formId/submissions"
          element={
            <PrivateRoute>
              <DataManagementPage />
            </PrivateRoute>
          }
        />

        <Route
          path="/submissions/:submissionId"
          element={
            <PrivateRoute>
              <SubmissionDetailPage />
            </PrivateRoute>
          }
        />

        <Route
          path="/teams/:teamId"
          element={
            <PrivateRoute>
              <TeamManagementPage />
            </PrivateRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster position="top-right" />
    </Suspense>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
