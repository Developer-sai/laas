import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import { useAuth } from './hooks/useAuth';

// Layout Components
import Layout from './components/layout/Layout';
import PublicLayout from './components/layout/PublicLayout';

// Public Pages
import LandingPage from './pages/public/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';

// Protected Pages - Customer
import CustomerDashboard from './pages/customer/Dashboard';
import MyCards from './pages/customer/MyCards';
import ScanQR from './pages/customer/ScanQR';
import CustomerProfile from './pages/customer/Profile';
import CustomerNotifications from './pages/customer/Notifications';
import CustomerTransactions from './pages/customer/Transactions';

// Protected Pages - Merchant
import MerchantDashboard from './pages/merchant/Dashboard';
import LoyaltyCards from './pages/merchant/LoyaltyCards';
import CreateCard from './pages/merchant/CreateCard';
import EditCard from './pages/merchant/EditCard';
import Customers from './pages/merchant/Customers';
import MerchantTransactions from './pages/merchant/Transactions';
import Analytics from './pages/merchant/Analytics';
import MerchantProfile from './pages/merchant/Profile';
import StaffScanner from './pages/merchant/StaffScanner';

// Admin Pages
import AdminDashboard from './pages/admin/Dashboard';
import AdminUsers from './pages/admin/Users';
import AdminMerchants from './pages/admin/Merchants';
import AdminAnalytics from './pages/admin/Analytics';

// Error Pages
import NotFoundPage from './pages/error/NotFoundPage';
import UnauthorizedPage from './pages/error/UnauthorizedPage';

// Loading Component
import LoadingSpinner from './components/ui/LoadingSpinner';

// Create a client for React Query
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
  },
});

// Protected Route Component
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

// Public Route Component (redirect if already authenticated)
const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (user) {
    // Redirect based on user role
    switch (user.role) {
      case 'CUSTOMER':
        return <Navigate to="/dashboard" replace />;
      case 'MERCHANT':
        return <Navigate to="/merchant/dashboard" replace />;
      case 'ADMIN':
        return <Navigate to="/admin/dashboard" replace />;
      default:
        return <Navigate to="/dashboard" replace />;
    }
  }

  return children;
};

// Main App Component
function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <div className="App min-h-screen bg-background">
            <Routes>
              {/* Public Routes */}
              <Route
                path="/"
                element={
                  <PublicRoute>
                    <PublicLayout>
                      <LandingPage />
                    </PublicLayout>
                  </PublicRoute>
                }
              />
              <Route
                path="/login"
                element={
                  <PublicRoute>
                    <PublicLayout>
                      <LoginPage />
                    </PublicLayout>
                  </PublicRoute>
                }
              />
              <Route
                path="/register"
                element={
                  <PublicRoute>
                    <PublicLayout>
                      <RegisterPage />
                    </PublicLayout>
                  </PublicRoute>
                }
              />
              <Route
                path="/forgot-password"
                element={
                  <PublicRoute>
                    <PublicLayout>
                      <ForgotPasswordPage />
                    </PublicLayout>
                  </PublicRoute>
                }
              />
              <Route
                path="/reset-password"
                element={
                  <PublicRoute>
                    <PublicLayout>
                      <ResetPasswordPage />
                    </PublicLayout>
                  </PublicRoute>
                }
              />

              {/* Customer Routes */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER']}>
                    <Layout>
                      <CustomerDashboard />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-cards"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER']}>
                    <Layout>
                      <MyCards />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/scan"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER']}>
                    <Layout>
                      <ScanQR />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER']}>
                    <Layout>
                      <CustomerProfile />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER']}>
                    <Layout>
                      <CustomerNotifications />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/transactions"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER']}>
                    <Layout>
                      <CustomerTransactions />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Merchant Routes */}
              <Route
                path="/merchant/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <MerchantDashboard />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/cards"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <LoyaltyCards />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/cards/create"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <CreateCard />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/cards/:id/edit"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <EditCard />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/customers"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <Customers />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/transactions"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <MerchantTransactions />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/analytics"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <Analytics />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/profile"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <MerchantProfile />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/merchant/scanner"
                element={
                  <ProtectedRoute allowedRoles={['MERCHANT']}>
                    <Layout>
                      <StaffScanner />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Admin Routes */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <Layout>
                      <AdminDashboard />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <Layout>
                      <AdminUsers />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/merchants"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <Layout>
                      <AdminMerchants />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/analytics"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <Layout>
                      <AdminAnalytics />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Error Routes */}
              <Route
                path="/unauthorized"
                element={
                  <PublicLayout>
                    <UnauthorizedPage />
                  </PublicLayout>
                }
              />
              <Route
                path="*"
                element={
                  <PublicLayout>
                    <NotFoundPage />
                  </PublicLayout>
                }
              />
            </Routes>

            {/* Global Toast Notifications */}
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: 'hsl(var(--card))',
                  color: 'hsl(var(--card-foreground))',
                  border: '1px solid hsl(var(--border))',
                },
                success: {
                  iconTheme: {
                    primary: 'hsl(var(--primary))',
                    secondary: 'hsl(var(--primary-foreground))',
                  },
                },
                error: {
                  iconTheme: {
                    primary: 'hsl(var(--destructive))',
                    secondary: 'hsl(var(--destructive-foreground))',
                  },
                },
              }}
            />
          </div>
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;