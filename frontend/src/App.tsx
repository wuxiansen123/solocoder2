import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Tasks from './pages/Tasks';
import TaskDetail from './pages/TaskDetail';
import Workflows from './pages/Workflows';
import WorkflowEditor from './pages/WorkflowEditor';
import Workers from './pages/Workers';
import DeadLetterQueue from './pages/DeadLetterQueue';
import Alerts from './pages/Alerts';
import Calendar from './pages/Calendar';
import Tenants from './pages/Tenants';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';

const App: React.FC = () => {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="tasks/:id" element={<TaskDetail />} />
          <Route path="workflows" element={<Workflows />} />
          <Route path="workflows/:id" element={<WorkflowEditor />} />
          <Route path="workers" element={<Workers />} />
          <Route path="dead-letter" element={<DeadLetterQueue />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="tenants" element={<Tenants />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
};

export default App;
