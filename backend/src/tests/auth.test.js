const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../server');
const { prisma } = require('../config/database');

// Mock Prisma
jest.mock('../config/database', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    },
    merchant: {
      create: jest.fn(),
      findUnique: jest.fn()
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn()
    }
  }
}));

// Mock bcrypt
jest.mock('bcryptjs');

// Mock JWT
jest.mock('jsonwebtoken');

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: {
    logAuth: jest.fn(),
    logError: jest.fn(),
    logBusiness: jest.fn()
  }
}));

describe('Authentication Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/auth/register', () => {
    const validCustomerData = {
      email: 'customer@test.com',
      password: 'Password123!',
      firstName: 'John',
      lastName: 'Doe',
      role: 'CUSTOMER'
    };

    const validMerchantData = {
      email: 'merchant@test.com',
      password: 'Password123!',
      firstName: 'Jane',
      lastName: 'Smith',
      role: 'MERCHANT',
      businessName: 'Test Business',
      businessType: 'RETAIL',
      businessAddress: '123 Test St',
      businessPhone: '+1234567890'
    };

    it('should register a customer successfully', async () => {
      const hashedPassword = 'hashedPassword123';
      const mockUser = {
        id: 'user-id-123',
        email: validCustomerData.email,
        firstName: validCustomerData.firstName,
        lastName: validCustomerData.lastName,
        role: 'CUSTOMER',
        isEmailVerified: false,
        createdAt: new Date()
      };

      prisma.user.findUnique.mockResolvedValue(null);
      bcrypt.hash.mockResolvedValue(hashedPassword);
      prisma.user.create.mockResolvedValue(mockUser);
      jwt.sign.mockReturnValue('mock-token');

      const response = await request(app)
        .post('/api/auth/register')
        .send(validCustomerData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Registration successful');
      expect(response.body.data.user.email).toBe(validCustomerData.email);
      expect(response.body.data.user.role).toBe('CUSTOMER');
      expect(response.body.data.tokens).toBeDefined();
    });

    it('should register a merchant successfully', async () => {
      const hashedPassword = 'hashedPassword123';
      const mockUser = {
        id: 'user-id-123',
        email: validMerchantData.email,
        firstName: validMerchantData.firstName,
        lastName: validMerchantData.lastName,
        role: 'MERCHANT',
        isEmailVerified: false,
        createdAt: new Date()
      };
      const mockMerchant = {
        id: 'merchant-id-123',
        userId: 'user-id-123',
        businessName: validMerchantData.businessName,
        businessType: validMerchantData.businessType
      };

      prisma.user.findUnique.mockResolvedValue(null);
      bcrypt.hash.mockResolvedValue(hashedPassword);
      prisma.user.create.mockResolvedValue(mockUser);
      prisma.merchant.create.mockResolvedValue(mockMerchant);
      jwt.sign.mockReturnValue('mock-token');

      const response = await request(app)
        .post('/api/auth/register')
        .send(validMerchantData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.role).toBe('MERCHANT');
      expect(prisma.merchant.create).toHaveBeenCalledWith({
        data: {
          userId: mockUser.id,
          businessName: validMerchantData.businessName,
          businessType: validMerchantData.businessType,
          businessAddress: validMerchantData.businessAddress,
          businessPhone: validMerchantData.businessPhone,
          isVerified: false
        }
      });
    });

    it('should return 409 if email already exists', async () => {
      const existingUser = {
        id: 'existing-user-id',
        email: validCustomerData.email
      };

      prisma.user.findUnique.mockResolvedValue(existingUser);

      const response = await request(app)
        .post('/api/auth/register')
        .send(validCustomerData)
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Email already registered');
    });

    it('should return 400 for invalid email format', async () => {
      const invalidData = {
        ...validCustomerData,
        email: 'invalid-email'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 400 for weak password', async () => {
      const invalidData = {
        ...validCustomerData,
        password: '123'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 400 for missing merchant business details', async () => {
      const invalidData = {
        email: 'merchant@test.com',
        password: 'Password123!',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'MERCHANT'
        // Missing business details
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });
  });

  describe('POST /api/auth/login', () => {
    const loginData = {
      email: 'test@example.com',
      password: 'Password123!'
    };

    it('should login successfully with valid credentials', async () => {
      const mockUser = {
        id: 'user-id-123',
        email: loginData.email,
        password: 'hashedPassword',
        firstName: 'John',
        lastName: 'Doe',
        role: 'CUSTOMER',
        isActive: true,
        isEmailVerified: true,
        lastLoginAt: null
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(true);
      jwt.sign.mockReturnValue('mock-token');
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        lastLoginAt: new Date()
      });
      prisma.refreshToken.create.mockResolvedValue({
        id: 'refresh-token-id',
        token: 'refresh-token'
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Login successful');
      expect(response.body.data.user.email).toBe(loginData.email);
      expect(response.body.data.tokens).toBeDefined();
      expect(response.body.data.tokens.accessToken).toBe('mock-token');
    });

    it('should return 401 for invalid email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid credentials');
    });

    it('should return 401 for invalid password', async () => {
      const mockUser = {
        id: 'user-id-123',
        email: loginData.email,
        password: 'hashedPassword',
        isActive: true,
        isEmailVerified: true
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(false);

      const response = await request(app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid credentials');
    });

    it('should return 401 for inactive user', async () => {
      const mockUser = {
        id: 'user-id-123',
        email: loginData.email,
        password: 'hashedPassword',
        isActive: false,
        isEmailVerified: true
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(true);

      const response = await request(app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Account is deactivated');
    });

    it('should return 401 for unverified email', async () => {
      const mockUser = {
        id: 'user-id-123',
        email: loginData.email,
        password: 'hashedPassword',
        isActive: true,
        isEmailVerified: false
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(true);

      const response = await request(app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Please verify your email before logging in');
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should refresh tokens successfully', async () => {
      const refreshTokenData = {
        refreshToken: 'valid-refresh-token'
      };

      const mockRefreshToken = {
        id: 'refresh-token-id',
        token: refreshTokenData.refreshToken,
        userId: 'user-id-123',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        user: {
          id: 'user-id-123',
          email: 'test@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'CUSTOMER',
          isActive: true
        }
      };

      prisma.refreshToken.findUnique.mockResolvedValue(mockRefreshToken);
      jwt.sign.mockReturnValue('new-access-token');
      prisma.refreshToken.update = jest.fn().mockResolvedValue({
        ...mockRefreshToken,
        lastUsedAt: new Date()
      });

      const response = await request(app)
        .post('/api/auth/refresh')
        .send(refreshTokenData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toBe('new-access-token');
    });

    it('should return 401 for invalid refresh token', async () => {
      const refreshTokenData = {
        refreshToken: 'invalid-refresh-token'
      };

      prisma.refreshToken.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/refresh')
        .send(refreshTokenData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid refresh token');
    });

    it('should return 401 for expired refresh token', async () => {
      const refreshTokenData = {
        refreshToken: 'expired-refresh-token'
      };

      const mockRefreshToken = {
        id: 'refresh-token-id',
        token: refreshTokenData.refreshToken,
        userId: 'user-id-123',
        expiresAt: new Date(Date.now() - 1000), // Expired
        user: {
          id: 'user-id-123',
          isActive: true
        }
      };

      prisma.refreshToken.findUnique.mockResolvedValue(mockRefreshToken);

      const response = await request(app)
        .post('/api/auth/refresh')
        .send(refreshTokenData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Refresh token expired');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout successfully', async () => {
      const logoutData = {
        refreshToken: 'valid-refresh-token'
      };

      prisma.refreshToken.delete.mockResolvedValue({
        id: 'refresh-token-id'
      });

      const response = await request(app)
        .post('/api/auth/logout')
        .send(logoutData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Logout successful');
      expect(prisma.refreshToken.delete).toHaveBeenCalledWith({
        where: { token: logoutData.refreshToken }
      });
    });

    it('should handle logout with invalid refresh token gracefully', async () => {
      const logoutData = {
        refreshToken: 'invalid-refresh-token'
      };

      prisma.refreshToken.delete.mockRejectedValue(new Error('Token not found'));

      const response = await request(app)
        .post('/api/auth/logout')
        .send(logoutData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Logout successful');
    });
  });

  describe('POST /api/auth/forgot-password', () => {
    it('should send password reset email successfully', async () => {
      const forgotPasswordData = {
        email: 'test@example.com'
      };

      const mockUser = {
        id: 'user-id-123',
        email: forgotPasswordData.email,
        firstName: 'John',
        isActive: true
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        passwordResetToken: 'reset-token',
        passwordResetExpires: new Date(Date.now() + 3600000)
      });

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send(forgotPasswordData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Password reset email sent');
    });

    it('should return success even for non-existent email (security)', async () => {
      const forgotPasswordData = {
        email: 'nonexistent@example.com'
      };

      prisma.user.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send(forgotPasswordData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Password reset email sent');
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('should reset password successfully', async () => {
      const resetPasswordData = {
        token: 'valid-reset-token',
        newPassword: 'NewPassword123!'
      };

      const mockUser = {
        id: 'user-id-123',
        email: 'test@example.com',
        passwordResetToken: resetPasswordData.token,
        passwordResetExpires: new Date(Date.now() + 3600000)
      };

      prisma.user.findFirst.mockResolvedValue(mockUser);
      bcrypt.hash.mockResolvedValue('new-hashed-password');
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        password: 'new-hashed-password',
        passwordResetToken: null,
        passwordResetExpires: null
      });

      const response = await request(app)
        .post('/api/auth/reset-password')
        .send(resetPasswordData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Password reset successful');
    });

    it('should return 400 for invalid or expired token', async () => {
      const resetPasswordData = {
        token: 'invalid-reset-token',
        newPassword: 'NewPassword123!'
      };

      prisma.user.findFirst.mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/reset-password')
        .send(resetPasswordData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid or expired reset token');
    });
  });
});