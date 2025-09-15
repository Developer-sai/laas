const { jest } = require('@jest/globals');

// Global test setup
beforeAll(async () => {
  // Set test environment variables
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing-only';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-for-testing-only';
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/laas_test';
  process.env.REDIS_URL = 'redis://localhost:6379/1';
  process.env.EMAIL_SERVICE = 'test';
  process.env.EMAIL_FROM = 'test@example.com';
  process.env.FRONTEND_URL = 'http://localhost:3000';
  process.env.RATE_LIMIT_WINDOW_MS = '900000';
  process.env.RATE_LIMIT_MAX_REQUESTS = '100';
  process.env.BCRYPT_ROUNDS = '10';
  process.env.SESSION_SECRET = 'test-session-secret';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.LOG_LEVEL = 'error';
  
  // Suppress console logs during tests unless explicitly needed
  if (!process.env.VERBOSE_TESTS) {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  }
});

beforeEach(() => {
  // Clear all mocks before each test
  jest.clearAllMocks();
  
  // Reset any global state
  delete require.cache[require.resolve('../server')];
});

afterEach(() => {
  // Clean up any timers or async operations
  jest.clearAllTimers();
  jest.useRealTimers();
});

afterAll(async () => {
  // Restore console methods
  if (console.log.mockRestore) {
    console.log.mockRestore();
  }
  if (console.warn.mockRestore) {
    console.warn.mockRestore();
  }
  if (console.error.mockRestore) {
    console.error.mockRestore();
  }
  
  // Close any open handles
  await new Promise(resolve => setTimeout(resolve, 100));
});

// Global test utilities
global.createMockUser = (overrides = {}) => {
  return {
    id: 'user-id-123',
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User',
    role: 'CUSTOMER',
    isActive: true,
    emailVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
};

global.createMockCustomer = (overrides = {}) => {
  return {
    id: 'customer-id-123',
    userId: 'user-id-123',
    dateOfBirth: '1990-01-01',
    phoneNumber: '+1234567890',
    preferences: {
      notifications: true,
      marketing: false,
      emailNotifications: true
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
};

global.createMockMerchant = (overrides = {}) => {
  return {
    id: 'merchant-id-123',
    userId: 'user-id-123',
    businessName: 'Test Business',
    businessType: 'RESTAURANT',
    businessAddress: '123 Test St',
    businessPhone: '+1987654321',
    isVerified: true,
    settings: {
      autoApproveRewards: true,
      notificationPreferences: {
        email: true,
        sms: false
      }
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
};

global.createMockLoyaltyCard = (overrides = {}) => {
  return {
    id: 'loyalty-card-123',
    merchantId: 'merchant-id-123',
    title: 'Test Loyalty Card',
    description: 'Test loyalty card description',
    type: 'POINTS',
    isActive: true,
    settings: {
      pointsPerDollar: 1,
      rewardThreshold: 100,
      maxPointsPerTransaction: 50,
      pointsExpiryDays: 365
    },
    design: {
      backgroundColor: '#ffffff',
      textColor: '#000000',
      accentColor: '#007bff'
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
};

global.createMockTransaction = (overrides = {}) => {
  return {
    id: 'transaction-123',
    customerLoyaltyCardId: 'customer-loyalty-card-123',
    merchantId: 'merchant-id-123',
    amount: 25.50,
    pointsEarned: 25,
    stampsEarned: 1,
    type: 'PURCHASE',
    status: 'COMPLETED',
    metadata: {
      items: ['Coffee', 'Pastry'],
      paymentMethod: 'CARD'
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
};

global.createMockNotification = (overrides = {}) => {
  return {
    id: 'notification-123',
    userId: 'user-id-123',
    type: 'REWARD_EARNED',
    title: 'Reward Earned!',
    message: 'You earned a free coffee!',
    isRead: false,
    data: {
      loyaltyCardId: 'loyalty-card-123',
      rewardType: 'FREE_ITEM'
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
};

global.createMockQRCode = (overrides = {}) => {
  return {
    id: 'qr-code-123',
    code: 'QR123456789',
    type: 'LOYALTY_CARD_ENROLLMENT',
    data: {
      loyaltyCardId: 'loyalty-card-123',
      merchantId: 'merchant-id-123'
    },
    isActive: true,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
};

// Mock JWT tokens for testing
global.createMockJWT = (payload = {}) => {
  const defaultPayload = {
    id: 'user-id-123',
    email: 'test@example.com',
    role: 'CUSTOMER',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (60 * 60) // 1 hour
  };
  
  return {
    ...defaultPayload,
    ...payload
  };
};

// Mock request/response helpers
global.createMockRequest = (overrides = {}) => {
  return {
    body: {},
    params: {},
    query: {},
    headers: {},
    user: null,
    ...overrides
  };
};

global.createMockResponse = () => {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    cookie: jest.fn().mockReturnThis(),
    clearCookie: jest.fn().mockReturnThis(),
    redirect: jest.fn().mockReturnThis(),
    locals: {}
  };
  return res;
};

// Database transaction mock helper
global.createMockTransaction = () => {
  return {
    commit: jest.fn(),
    rollback: jest.fn(),
    user: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    },
    customer: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn()
    },
    merchant: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn()
    },
    loyaltyCard: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    },
    customerLoyaltyCard: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    },
    transaction: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn()
    },
    notification: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    },
    qrCode: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    }
  };
};

// Test data generators
global.generateTestEmail = (prefix = 'test') => {
  const timestamp = Date.now();
  return `${prefix}${timestamp}@example.com`;
};

global.generateTestPhoneNumber = () => {
  const randomNum = Math.floor(Math.random() * 9000000000) + 1000000000;
  return `+1${randomNum}`;
};

global.generateTestBusinessName = () => {
  const businesses = [
    'Coffee Corner',
    'Pizza Palace',
    'Burger Barn',
    'Sushi Spot',
    'Taco Town',
    'Bakery Bliss',
    'Smoothie Station',
    'Sandwich Shop'
  ];
  const randomIndex = Math.floor(Math.random() * businesses.length);
  const timestamp = Date.now().toString().slice(-4);
  return `${businesses[randomIndex]} ${timestamp}`;
};

// Async test helpers
global.waitFor = (ms) => new Promise(resolve => setTimeout(resolve, ms));

global.waitForCondition = async (condition, timeout = 5000, interval = 100) => {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeout) {
    if (await condition()) {
      return true;
    }
    await waitFor(interval);
  }
  
  throw new Error(`Condition not met within ${timeout}ms`);
};

// Error simulation helpers
global.simulateDatabaseError = (message = 'Database connection failed') => {
  const error = new Error(message);
  error.code = 'P2002'; // Prisma unique constraint error code
  return error;
};

global.simulateValidationError = (field, message) => {
  const error = new Error('Validation failed');
  error.details = [{
    field,
    message,
    code: 'VALIDATION_ERROR'
  }];
  return error;
};

// Test environment checks
global.isTestEnvironment = () => process.env.NODE_ENV === 'test';

global.skipIfNotTestEnv = (testName) => {
  if (!isTestEnvironment()) {
    console.warn(`Skipping test '${testName}' - not in test environment`);
    return true;
  }
  return false;
};

// Performance testing helpers
global.measureExecutionTime = async (fn) => {
  const startTime = process.hrtime.bigint();
  const result = await fn();
  const endTime = process.hrtime.bigint();
  const executionTime = Number(endTime - startTime) / 1000000; // Convert to milliseconds
  
  return {
    result,
    executionTime
  };
};

// Memory usage helpers for performance tests
global.getMemoryUsage = () => {
  const usage = process.memoryUsage();
  return {
    rss: Math.round(usage.rss / 1024 / 1024 * 100) / 100, // MB
    heapTotal: Math.round(usage.heapTotal / 1024 / 1024 * 100) / 100, // MB
    heapUsed: Math.round(usage.heapUsed / 1024 / 1024 * 100) / 100, // MB
    external: Math.round(usage.external / 1024 / 1024 * 100) / 100 // MB
  };
};

// Custom matchers
expect.extend({
  toBeValidEmail(received) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const pass = emailRegex.test(received);
    
    if (pass) {
      return {
        message: () => `expected ${received} not to be a valid email`,
        pass: true
      };
    } else {
      return {
        message: () => `expected ${received} to be a valid email`,
        pass: false
      };
    }
  },
  
  toBeValidPhoneNumber(received) {
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    const pass = phoneRegex.test(received);
    
    if (pass) {
      return {
        message: () => `expected ${received} not to be a valid phone number`,
        pass: true
      };
    } else {
      return {
        message: () => `expected ${received} to be a valid phone number`,
        pass: false
      };
    }
  },
  
  toBeWithinRange(received, min, max) {
    const pass = received >= min && received <= max;
    
    if (pass) {
      return {
        message: () => `expected ${received} not to be within range ${min}-${max}`,
        pass: true
      };
    } else {
      return {
        message: () => `expected ${received} to be within range ${min}-${max}`,
        pass: false
      };
    }
  },
  
  toHaveValidJWTStructure(received) {
    const jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+$/;
    const pass = typeof received === 'string' && jwtRegex.test(received);
    
    if (pass) {
      return {
        message: () => `expected ${received} not to have valid JWT structure`,
        pass: true
      };
    } else {
      return {
        message: () => `expected ${received} to have valid JWT structure`,
        pass: false
      };
    }
  }
});

// Export for use in other test files
module.exports = {
  createMockUser: global.createMockUser,
  createMockCustomer: global.createMockCustomer,
  createMockMerchant: global.createMockMerchant,
  createMockLoyaltyCard: global.createMockLoyaltyCard,
  createMockTransaction: global.createMockTransaction,
  createMockNotification: global.createMockNotification,
  createMockQRCode: global.createMockQRCode,
  createMockJWT: global.createMockJWT,
  createMockRequest: global.createMockRequest,
  createMockResponse: global.createMockResponse,
  waitFor: global.waitFor,
  waitForCondition: global.waitForCondition,
  measureExecutionTime: global.measureExecutionTime,
  getMemoryUsage: global.getMemoryUsage
};