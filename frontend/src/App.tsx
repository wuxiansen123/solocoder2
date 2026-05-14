import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TeamProvider } from './context/TeamContext';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const WorkspacePage = lazy(() => import('./pages/WorkspacePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const TrashPage = lazy(() => import('./pages/TrashPage'));
const SharedPage = lazy(() => import('./pages/SharedPage'));
const PublicDocPage = lazy(() => import('./pages/PublicDocPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const InvitePage = lazy(() => import('./pages/InvitePage'));

const LoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-gray-50">
    <div className="text-center">
      <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
      <p className="mt-4 text-gray-500">加载中...</p>
    </div>
  </div>
);

const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return <LoadingFallback />;
  }
  
  return user ? <>{children}</> : <Navigate to="/login" />;
};

const AppRoutes = () => {
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      if ('requestIdleCallback' in window) {
        (window as any).requestIdleCallback(() => {
          import('./components/editor/VirtualScrollEditor');
          import('./components/comments/CommentPanel');
          import('./components/versions/VersionHistory');
        });
      }
    }
  }, [user]);

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        <Route path="/login" element={!user ? <LoginPage /> : <Navigate to="/dashboard" />} />
        <Route path="/register" element={!user ? <RegisterPage /> : <Navigate to="/dashboard" />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/public/:shareId" element={<PublicDocPage />} />
        
        <Route path="/" element={
          <PrivateRoute>
            <TeamProvider>
              <Navigate to="/dashboard" />
            </TeamProvider>
          </PrivateRoute>
        } />
        
        <Route path="/dashboard" element={
          <PrivateRoute>
            <TeamProvider>
              <DashboardPage />
            </TeamProvider>
          </PrivateRoute>
        } />
        
        <Route path="/workspace/:documentId" element={
          <PrivateRoute>
            <TeamProvider>
              <WorkspacePage />
            </TeamProvider>
          </PrivateRoute>
        } />
        
        <Route path="/search" element={
          <PrivateRoute>
            <TeamProvider>
              <SearchPage />
            </TeamProvider>
          </PrivateRoute>
        } />
        
        <Route path="/shared" element={
          <PrivateRoute>
            <TeamProvider>
              <SharedPage />
            </TeamProvider>
          </PrivateRoute>
        } />
        
        <Route path="/trash" element={
          <PrivateRoute>
            <TeamProvider>
              <TrashPage />
            </TeamProvider>
          </PrivateRoute>
        } />
        
        <Route path="/settings" element={
          <PrivateRoute>
            <TeamProvider>
              <SettingsPage />
            </TeamProvider>
          </PrivateRoute>
        } />
      </Routes>
    </Suspense>
  );
};

function App() {
  return (
    <Router>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
}

export default App;
