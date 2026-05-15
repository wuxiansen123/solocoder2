import React from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Accounts from './pages/Accounts';
import Budgets from './pages/Budgets';
import Books from './pages/Books';
import Reports from './pages/Reports';
import ImportExport from './pages/ImportExport';
import ScheduledTransactions from './pages/ScheduledTransactions';
import BackupSettings from './pages/BackupSettings';
import './index.css';

const App: React.FC = () => {
  return (
    <AppProvider>
      <Router>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/budgets" element={<Budgets />} />
            <Route path="/books" element={<Books />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/import-export" element={<ImportExport />} />
            <Route path="/scheduled" element={<ScheduledTransactions />} />
            <Route path="/backup" element={<BackupSettings />} />
          </Routes>
        </Layout>
      </Router>
    </AppProvider>
  );
};

export default App;
