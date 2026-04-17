import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import PassPage from './pages/public/PassPage';
import RsvpPage from './pages/public/RsvpPage';
import Login from './pages/admin/Login';
import Dashboard from './pages/admin/Dashboard';
import Scan from './pages/admin/Scan';
import Activity from './pages/admin/Activity';
import Guests from './pages/admin/Guests';
import Seats from './pages/admin/Seats';
import Settings from './pages/admin/Settings';
import BotPage from './pages/admin/Bot';
import Broadcast from './pages/admin/Broadcast';
import LivePage from './pages/admin/Live';
import AdminLayout from './components/AdminLayout';
import { isAuthBypassEnabled } from './lib/supabase';

function App() {
  const fallbackPath = isAuthBypassEnabled ? '/admin/dashboard' : '/admin/login';
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/pass/:token" element={<PassPage />} />
        <Route path="/rsvp/:token" element={<RsvpPage />} />
        <Route path="/admin/login" element={<Login />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="scan" element={<Scan />} />
          <Route path="guests" element={<Guests />} />
          <Route path="seats" element={<Seats />} />
          <Route path="activity" element={<Activity />} />
          <Route path="settings" element={<Settings />} />
          <Route path="bot" element={<BotPage />} />
          <Route path="broadcast" element={<Broadcast />} />
          <Route path="live" element={<LivePage />} />
          {/* Legacy redirects */}
          <Route path="checkin" element={<Navigate to="/admin/scan" replace />} />
          <Route path="redemptions" element={<Navigate to="/admin/scan" replace />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>
        <Route path="*" element={<Navigate to={fallbackPath} replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
