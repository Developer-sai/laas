import axios from 'axios';

// Base API configuration
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api/v1';

// Create axios instance for authentication endpoints
export const authAPI = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Create axios instance for general API calls
export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handle common errors
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      window.location.href = '/login';
    }
    
    return Promise.reject(error);
  }
);

// Auth API endpoints
export const authService = {
  // Authentication
  login: (credentials) => authAPI.post('/auth/login', credentials),
  register: (userData) => authAPI.post('/auth/register', userData),
  logout: () => authAPI.post('/auth/logout'),
  refreshToken: (refreshToken) => authAPI.post('/auth/refresh-token', { refreshToken }),
  
  // Password management
  forgotPassword: (email) => authAPI.post('/auth/forgot-password', { email }),
  resetPassword: (token, newPassword) => authAPI.post('/auth/reset-password', { token, newPassword }),
  changePassword: (currentPassword, newPassword) => authAPI.post('/auth/change-password', { currentPassword, newPassword }),
  
  // Email verification
  verifyEmail: (token) => authAPI.post('/auth/verify-email', { token }),
  resendVerification: () => authAPI.post('/auth/resend-verification'),
  
  // User profile
  getProfile: () => authAPI.get('/auth/me'),
};

// User API endpoints
export const userService = {
  // Profile management
  updateProfile: (userData) => api.put('/users/profile', userData),
  uploadAvatar: (formData) => api.post('/users/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  deleteAccount: () => api.delete('/users/account'),
  
  // Notifications
  getNotifications: (params) => api.get('/users/notifications', { params }),
  markNotificationRead: (id) => api.put(`/users/notifications/${id}/read`),
  markAllNotificationsRead: () => api.put('/users/notifications/read-all'),
  deleteNotification: (id) => api.delete(`/users/notifications/${id}`),
  
  // User statistics
  getStats: () => api.get('/users/stats'),
  
  // Referrals
  getReferrals: () => api.get('/users/referrals'),
  generateReferralCode: () => api.post('/users/referrals/generate'),
};

// Loyalty Card API endpoints
export const loyaltyCardService = {
  // CRUD operations
  getCards: (params) => api.get('/loyalty-cards', { params }),
  getCard: (id) => api.get(`/loyalty-cards/${id}`),
  createCard: (cardData) => api.post('/loyalty-cards', cardData),
  updateCard: (id, cardData) => api.put(`/loyalty-cards/${id}`, cardData),
  deleteCard: (id) => api.delete(`/loyalty-cards/${id}`),
  
  // Card management
  toggleCardStatus: (id) => api.put(`/loyalty-cards/${id}/toggle-status`),
  duplicateCard: (id) => api.post(`/loyalty-cards/${id}/duplicate`),
  
  // Customer enrollment
  enrollCustomer: (cardId, customerId) => api.post(`/loyalty-cards/${cardId}/enroll`, { customerId }),
  unenrollCustomer: (cardId, customerId) => api.delete(`/loyalty-cards/${cardId}/customers/${customerId}`),
  getCardCustomers: (cardId, params) => api.get(`/loyalty-cards/${cardId}/customers`, { params }),
  
  // QR Code
  generateQRCode: (cardId) => api.get(`/loyalty-cards/${cardId}/qr-code`),
  
  // Analytics
  getCardAnalytics: (cardId, params) => api.get(`/loyalty-cards/${cardId}/analytics`, { params }),
  
  // Customer perspective
  getMyCards: (params) => api.get('/loyalty-cards/my-cards', { params }),
  joinCard: (cardCode) => api.post('/loyalty-cards/join', { cardCode }),
  leaveCard: (cardId) => api.delete(`/loyalty-cards/${cardId}/leave`),
};

// Transaction API endpoints
export const transactionService = {
  // Transaction management
  getTransactions: (params) => api.get('/transactions', { params }),
  getTransaction: (id) => api.get(`/transactions/${id}`),
  
  // Points and stamps
  earnPoints: (data) => api.post('/transactions/earn-points', data),
  earnStamps: (data) => api.post('/transactions/earn-stamps', data),
  redeemReward: (data) => api.post('/transactions/redeem', data),
  
  // Refunds
  refundTransaction: (id, reason) => api.post(`/transactions/${id}/refund`, { reason }),
  
  // Analytics
  getAnalyticsSummary: (params) => api.get('/transactions/analytics/summary', { params }),
};

// Customer API endpoints
export const customerService = {
  // Customer management (for merchants)
  getCustomers: (params) => api.get('/customers', { params }),
  getCustomer: (id) => api.get(`/customers/${id}`),
  updateCustomer: (id, data) => api.put(`/customers/${id}`, data),
  
  // Customer loyalty cards
  getCustomerCards: (customerId) => api.get(`/customers/${customerId}/cards`),
  getCustomerTransactions: (customerId, params) => api.get(`/customers/${customerId}/transactions`, { params }),
  
  // Customer stats
  getCustomerStats: (customerId) => api.get(`/customers/${customerId}/stats`),
};

// Merchant API endpoints
export const merchantService = {
  // Merchant profile
  updateMerchantProfile: (data) => api.put('/merchants/profile', data),
  uploadBusinessLogo: (formData) => api.post('/merchants/logo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  
  // Business verification
  submitVerificationDocuments: (formData) => api.post('/merchants/verification', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  getVerificationStatus: () => api.get('/merchants/verification-status'),
  
  // Analytics
  getDashboardStats: (params) => api.get('/merchants/dashboard-stats', { params }),
  getRevenueAnalytics: (params) => api.get('/merchants/revenue-analytics', { params }),
  getCustomerAnalytics: (params) => api.get('/merchants/customer-analytics', { params }),
  
  // Staff management
  getStaff: () => api.get('/merchants/staff'),
  inviteStaff: (data) => api.post('/merchants/staff/invite', data),
  updateStaffRole: (staffId, role) => api.put(`/merchants/staff/${staffId}/role`, { role }),
  removeStaff: (staffId) => api.delete(`/merchants/staff/${staffId}`),
};

// Admin API endpoints
export const adminService = {
  // User management
  getUsers: (params) => api.get('/admin/users', { params }),
  getUser: (id) => api.get(`/admin/users/${id}`),
  updateUser: (id, data) => api.put(`/admin/users/${id}`, data),
  deleteUser: (id) => api.delete(`/admin/users/${id}`),
  
  // Merchant management
  getMerchants: (params) => api.get('/admin/merchants', { params }),
  getMerchant: (id) => api.get(`/admin/merchants/${id}`),
  approveMerchant: (id) => api.put(`/admin/merchants/${id}/approve`),
  rejectMerchant: (id, reason) => api.put(`/admin/merchants/${id}/reject`, { reason }),
  suspendMerchant: (id, reason) => api.put(`/admin/merchants/${id}/suspend`, { reason }),
  
  // System analytics
  getSystemStats: () => api.get('/admin/stats'),
  getPlatformAnalytics: (params) => api.get('/admin/analytics', { params }),
  
  // Content management
  getReports: (params) => api.get('/admin/reports', { params }),
  resolveReport: (id, action) => api.put(`/admin/reports/${id}/resolve`, { action }),
};

// QR Code and Scanning
export const qrService = {
  // Generate QR codes
  generateCardQR: (cardId) => api.get(`/qr/card/${cardId}`),
  generateCustomQR: (data) => api.post('/qr/generate', data),
  generateQRCode: (cardId, data) => api.post(`/qr/generate/${cardId}`, data),
  generateCustomQRCode: (data) => api.post('/qr/custom', data),
  generateStaffQRCode: (cardId, data) => api.post(`/qr/staff/${cardId}`, data),
  
  // Scan and validate
  validateQRCode: (qrData) => api.post('/qr/validate', { qrData }),
  scanAndJoin: (qrData) => api.post('/qr/scan-join', { qrData }),
  scanQRCode: (data) => api.post('/qr/scan', data),
  
  // QR Code management
  getQRCodeAnalytics: (cardId) => api.get(`/qr/analytics/${cardId}`),
  deactivateQRCode: (qrCodeId) => api.put(`/qr/deactivate/${qrCodeId}`),
  getQRCodeHistory: (params) => api.get('/qr/history', { params }),
};

// File upload service
export const uploadService = {
  uploadImage: (file, type = 'general') => {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('type', type);
    
    return api.post('/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  
  uploadDocument: (file, type) => {
    const formData = new FormData();
    formData.append('document', file);
    formData.append('type', type);
    
    return api.post('/upload/document', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  
  deleteFile: (fileId) => api.delete(`/upload/${fileId}`),
};

// Notification service
export const notificationService = {
  // Push notifications
  subscribeToPush: (subscription) => api.post('/notifications/subscribe', subscription),
  unsubscribeFromPush: () => api.post('/notifications/unsubscribe'),
  
  // Email preferences
  updateEmailPreferences: (preferences) => api.put('/notifications/email-preferences', preferences),
  getEmailPreferences: () => api.get('/notifications/email-preferences'),
  
  // Send notifications (admin/merchant)
  sendNotification: (data) => api.post('/notifications/send', data),
  sendBulkNotification: (data) => api.post('/notifications/send-bulk', data),
};

// Wallet integration service
export const walletService = {
  // Apple Wallet
  generateApplePass: (cardId) => api.get(`/wallet/apple/${cardId}`, {
    responseType: 'blob'
  }),
  
  // Google Wallet
  generateGooglePass: (cardId) => api.get(`/wallet/google/${cardId}`),
  
  // Pass updates
  updatePass: (cardId, data) => api.put(`/wallet/update/${cardId}`, data),
};

// Analytics service
export const analyticsService = {
  // Track events
  trackEvent: (event, properties) => api.post('/analytics/track', { event, properties }),
  
  // Get insights
  getInsights: (params) => api.get('/analytics/insights', { params }),
  getReports: (params) => api.get('/analytics/reports', { params }),
  
  // Export data
  exportData: (type, params) => api.get(`/analytics/export/${type}`, {
    params,
    responseType: 'blob'
  }),
};

// Health check
export const healthService = {
  checkHealth: () => api.get('/health'),
  checkDatabase: () => api.get('/health/database'),
};

// Error handling utility
export const handleApiError = (error) => {
  if (error.response) {
    // Server responded with error status
    const { status, data } = error.response;
    return {
      status,
      message: data.message || 'An error occurred',
      errors: data.errors || [],
    };
  } else if (error.request) {
    // Request was made but no response received
    return {
      status: 0,
      message: 'Network error. Please check your connection.',
      errors: [],
    };
  } else {
    // Something else happened
    return {
      status: 0,
      message: error.message || 'An unexpected error occurred',
      errors: [],
    };
  }
};

// Request retry utility
export const retryRequest = async (requestFn, maxRetries = 3, delay = 1000) => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await requestFn();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, i)));
    }
  }
};

export default api;