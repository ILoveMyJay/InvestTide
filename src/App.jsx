import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { Login } from './pages/Login';
import { MarketOverview } from './pages/MarketOverview';
import { Events } from './pages/Events';
import { Watchlist } from './pages/Watchlist';
import { Signals } from './pages/Signals';
import { StockDetail } from './pages/StockDetail';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('investtide_user') || localStorage.getItem('tidesight_user') || localStorage.getItem('stockscope_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [lastUpdated, setLastUpdated] = useState(new Date());

  const handleLoginSuccess = (userData) => {
    setUser(userData);
    localStorage.setItem('investtide_user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('investtide_user');
    localStorage.removeItem('tidesight_user');
    localStorage.removeItem('stockscope_user');
    fetch('/api/logout', { method: 'POST' }).catch(() => {});
  };

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login onSuccess={handleLoginSuccess} />} />
        <Route
          path="/*"
          element={
            <Layout user={user} onLogout={handleLogout} lastUpdated={lastUpdated}>
              <ErrorBoundary>
                <Routes>
                  <Route path="/" element={<MarketOverview setLastUpdated={setLastUpdated} />} />
                  <Route path="/events" element={<Events />} />
                  <Route path="/watchlist" element={<Watchlist />} />
                  <Route path="/signals" element={<Signals />} />
                  <Route path="/stock/:code" element={<StockDetail />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </ErrorBoundary>
            </Layout>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
