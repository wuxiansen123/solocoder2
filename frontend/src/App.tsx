import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import TicketList from './pages/TicketList';
import TicketDetail from './pages/TicketDetail';
import KnowledgeBase from './pages/KnowledgeBase';
import Reports from './pages/Reports';
import AutomationRules from './pages/AutomationRules';
import QualityReport from './pages/QualityReport';
import Layout from './components/Layout';
import { useAuthStore } from './store/useAuthStore';
import { authAPI } from './services/api';

// Portal imports
import PortalLogin from './pages/portal/PortalLogin';
import PortalLayout from './components/portal/PortalLayout';
import PortalTicketList from './pages/portal/PortalTicketList';
import PortalTicketDetail from './pages/portal/PortalTicketDetail';
import PortalKnowledge from './pages/portal/PortalKnowledge';
import PortalKnowledgeDetail from './pages/portal/PortalKnowledgeDetail';
import PortalCreateTicket from './pages/portal/PortalCreateTicket';
import { usePortalAuthStore } from './store/usePortalAuthStore';

const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" />;
};

const PortalPrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = usePortalAuthStore((state) => state.isAuthenticated);
  return isAuthenticated ? <>{children}</> : <Navigate to="/portal/login" />;
};

const App: React.FC = () => {
  const { isAuthenticated, setUser } = useAuthStore();

  useEffect(() => {
    const fetchUser = async () => {
      if (isAuthenticated) {
        try {
          const response = await authAPI.getCurrentUser();
          setUser(response.data.data);
        } catch (error) {
          console.error('Failed to fetch user:', error);
        }
      }
    };
    fetchUser();
  }, [isAuthenticated, setUser]);

  return (
    <ConfigProvider locale={zhCN}>
      <Router>
        <Routes>
          {/* Admin routes */}
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="tickets" element={<TicketList />} />
            <Route path="tickets/:id" element={<TicketDetail />} />
            <Route path="knowledge" element={<KnowledgeBase />} />
            <Route path="reports" element={<Reports />} />
            <Route path="automation" element={<AutomationRules />} />
            <Route path="quality" element={<QualityReport />} />
          </Route>

          {/* Portal routes */}
          <Route path="/portal/login" element={<PortalLogin />} />
          <Route
            path="/portal"
            element={
              <PortalPrivateRoute>
                <PortalLayout />
              </PortalPrivateRoute>
            }
          >
            <Route index element={<Navigate to="/portal/tickets" replace />} />
            <Route path="tickets" element={<PortalTicketList />} />
            <Route path="tickets/:id" element={<PortalTicketDetail />} />
            <Route path="knowledge" element={<PortalKnowledge />} />
            <Route path="knowledge/:id" element={<PortalKnowledgeDetail />} />
            <Route path="create-ticket" element={<PortalCreateTicket />} />
          </Route>
        </Routes>
      </Router>
    </ConfigProvider>
  );
};

export default App;
