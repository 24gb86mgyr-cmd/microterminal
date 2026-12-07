import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
// Add page imports here
import Home from '@/pages/Home';
import Device from '@/pages/Device';
import Serial from '@/pages/Serial';
import Fundamentals from '@/pages/Fundamentals';
import Wexp from '@/pages/Wexp';
import Network from '@/pages/Network';
import Nfc from '@/pages/Nfc';
import Power from '@/pages/Power';
import Chronos from '@/pages/Chronos';
import Lab from '@/pages/Lab';
import Firmware from '@/pages/Firmware';
import Flash from '@/pages/Flash';
import Ble from '@/pages/Ble';
import Lora from '@/pages/Lora';
import Gnss from '@/pages/Gnss';
import Flows from '@/pages/Flows';
import Mesh from '@/pages/Mesh';
import Layout from '@/components/Layout';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import OAuthConsent from '@/pages/OAuthConsent';
import ProtectedRoute from '@/components/ProtectedRoute';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Routes>
      {/* Add your page Route elements here */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/oauth/consent" element={<OAuthConsent />} />

      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/device" element={<Device />} />
          <Route path="/serial" element={<Serial />} />
          <Route path="/fundamentals" element={<Fundamentals />} />
          <Route path="/wexp" element={<Wexp />} />
          <Route path="/network" element={<Network />} />
          <Route path="/nfc" element={<Nfc />} />
          <Route path="/ble" element={<Ble />} />
          <Route path="/lora" element={<Lora />} />
          <Route path="/gnss" element={<Gnss />} />
          <Route path="/flows" element={<Flows />} />
          <Route path="/mesh" element={<Mesh />} />
          <Route path="/power" element={<Power />} />
          <Route path="/chronos" element={<Chronos />} />
          <Route path="/lab" element={<Lab />} />
          <Route path="/firmware" element={<Firmware />} />
          <Route path="/flash" element={<Flash />} />
        </Route>
      </Route>

      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App