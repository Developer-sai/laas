const request = require('supertest');
const app = require('../server');
const { prisma } = require('../config/database');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const UserService = require('../services/userService');

// Mock dependencies
jest.mock('../config/database', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn()
    },
    customer: {
      findUnique: jest.fn(),
      update: jest.fn()
    },
    merchant: {
      findUnique: jest.fn(),
      update: jest.fn()
    },
    customerLoyaltyCard: {
      findMany: jest.fn(),
      count: jest.fn()
    },
    transaction: {
      findMany: jest.fn(),
      count: jest.fn()
    },
    loyaltyCard: {
      findMany: jest.fn(),
      count: jest.fn()
    }
  }
}));

jest.mock('jsonwebtoken');
jest.mock('bcryptjs');

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: {
    logBusiness: jest.fn(),
    logError: jest.fn()
  }
}));

// Mock UserService
jest.mock('../services/userService');

describe('User Routes', () => {
  let customerToken, merchantToken, adminToken;
  const mockCustomerId = 'customer-id-123';
  const mockMerchantId = 'merchant-id-123';
  const mockUserId = 'user-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock JWT verification
    jwt.verify = jest.fn();
    
    // Create mock tokens
    customerToken = 'Bearer customer-jwt-token';
    merchantToken = 'Bearer merchant-jwt-token';
    adminToken = 'Bearer admin-jwt-token';
  });

  describe('GET /api/users/profile', () => {
    it('should get customer profile successfully', async () => {
      const mockCustomerProfile = {
        id: mockUserId,
        email: 'customer@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'CUSTOMER',
        isActive: true,
        emailVerified: true,
        createdAt: new Date(),
        customer: {
          id: mockCustomerId,
          dateOfBirth: '1990-01-01',
          phoneNumber: '+1234567890',
          preferences: {
            notifications: true,
            marketing: false
          }
        }
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue(mockCustomerProfile);

      const response = await request(app)
        .get('/api/users/profile')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('customer@example.com');
      expect(response.body.data.user.firstName).toBe('John');
      expect(response.body.data.user.customer.phoneNumber).toBe('+1234567890');
    });

    it('should get merchant profile successfully', async () => {
      const mockMerchantProfile = {
        id: mockUserId,
        email: 'merchant@example.com',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'MERCHANT',
        isActive: true,
        emailVerified: true,
        createdAt: new Date(),
        merchant: {
          id: mockMerchantId,
          businessName: 'Coffee Shop',
          businessType: 'RESTAURANT',
          businessAddress: '123 Main St',
          businessPhone: '+1987654321',
          isVerified: true,
          settings: {
            autoApproveRewards: true,
            notificationPreferences: {
              email: true,
              sms: false
            }
          }
        }
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue(mockMerchantProfile);

      const response = await request(app)
        .get('/api/users/profile')
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.merchant.businessName).toBe('Coffee Shop');
      expect(response.body.data.user.merchant.isVerified).toBe(true);
    });

    it('should return 404 for non-existent user', async () => {
      jwt.verify.mockReturnValue({
        id: 'non-existent-user',
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/users/profile')
        .set('Authorization', customerToken)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('User not found');
    });
  });

  describe('PUT /api/users/profile', () => {
    const validUpdateData = {
      firstName: 'Updated John',
      lastName: 'Updated Doe',
      phoneNumber: '+1111111111',
      preferences: {
        notifications: false,
        marketing: true
      }
    };

    it('should update customer profile successfully', async () => {
      const mockUser = {
        id: mockUserId,
        email: 'customer@example.com',
        role: 'CUSTOMER',
        customer: {
          id: mockCustomerId
        }
      };

      const mockUpdatedUser = {
        ...mockUser,
        firstName: validUpdateData.firstName,
        lastName: validUpdateData.lastName,
        customer: {
          id: mockCustomerId,
          phoneNumber: validUpdateData.phoneNumber,
          preferences: validUpdateData.preferences
        }
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue(mockUser);
      UserService.prototype.updateProfile = jest.fn().mockResolvedValue(mockUpdatedUser);

      const response = await request(app)
        .put('/api/users/profile')
        .set('Authorization', customerToken)
        .send(validUpdateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Profile updated successfully');
      expect(response.body.data.user.firstName).toBe(validUpdateData.firstName);
      expect(response.body.data.user.customer.phoneNumber).toBe(validUpdateData.phoneNumber);
    });

    it('should update merchant profile successfully', async () => {
      const merchantUpdateData = {
        firstName: 'Updated Jane',
        lastName: 'Updated Smith',
        businessName: 'Updated Coffee Shop',
        businessAddress: '456 New St',
        businessPhone: '+1222222222'
      };

      const mockMerchant = {
        id: mockUserId,
        email: 'merchant@example.com',
        role: 'MERCHANT',
        merchant: {
          id: mockMerchantId
        }
      };

      const mockUpdatedMerchant = {
        ...mockMerchant,
        firstName: merchantUpdateData.firstName,
        lastName: merchantUpdateData.lastName,
        merchant: {
          id: mockMerchantId,
          businessName: merchantUpdateData.businessName,
          businessAddress: merchantUpdateData.businessAddress,
          businessPhone: merchantUpdateData.businessPhone
        }
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue(mockMerchant);
      UserService.prototype.updateProfile = jest.fn().mockResolvedValue(mockUpdatedMerchant);

      const response = await request(app)
        .put('/api/users/profile')
        .set('Authorization', merchantToken)
        .send(merchantUpdateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.merchant.businessName).toBe(merchantUpdateData.businessName);
    });

    it('should return 400 for invalid email format', async () => {
      const invalidUpdateData = {
        ...validUpdateData,
        email: 'invalid-email-format'
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .put('/api/users/profile')
        .set('Authorization', customerToken)
        .send(invalidUpdateData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 400 for invalid phone number format', async () => {
      const invalidUpdateData = {
        ...validUpdateData,
        phoneNumber: 'invalid-phone'
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .put('/api/users/profile')
        .set('Authorization', customerToken)
        .send(invalidUpdateData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });
  });

  describe('PUT /api/users/change-password', () => {
    const validPasswordData = {
      currentPassword: 'currentPassword123',
      newPassword: 'newPassword456',
      confirmPassword: 'newPassword456'
    };

    it('should change password successfully', async () => {
      const mockUser = {
        id: mockUserId,
        email: 'user@example.com',
        password: 'hashedCurrentPassword'
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(true); // Current password is correct
      bcrypt.hash.mockResolvedValue('hashedNewPassword');
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        password: 'hashedNewPassword'
      });

      const response = await request(app)
        .put('/api/users/change-password')
        .set('Authorization', customerToken)
        .send(validPasswordData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Password changed successfully');
    });

    it('should return 400 for incorrect current password', async () => {
      const mockUser = {
        id: mockUserId,
        email: 'user@example.com',
        password: 'hashedCurrentPassword'
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(false); // Current password is incorrect

      const response = await request(app)
        .put('/api/users/change-password')
        .set('Authorization', customerToken)
        .send(validPasswordData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Current password is incorrect');
    });

    it('should return 400 for password confirmation mismatch', async () => {
      const invalidPasswordData = {
        ...validPasswordData,
        confirmPassword: 'differentPassword'
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .put('/api/users/change-password')
        .set('Authorization', customerToken)
        .send(invalidPasswordData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 400 for weak new password', async () => {
      const weakPasswordData = {
        ...validPasswordData,
        newPassword: '123',
        confirmPassword: '123'
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .put('/api/users/change-password')
        .set('Authorization', customerToken)
        .send(weakPasswordData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });
  });

  describe('GET /api/users/dashboard-stats', () => {
    it('should get customer dashboard stats', async () => {
      const mockStats = {
        totalLoyaltyCards: 5,
        totalPoints: 250,
        totalStamps: 15,
        availableRewards: 2,
        recentTransactions: 8,
        favoriteCategories: ['RESTAURANT', 'RETAIL']
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      UserService.prototype.getCustomerDashboardStats = jest.fn().mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/users/dashboard-stats')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.stats.totalLoyaltyCards).toBe(5);
      expect(response.body.data.stats.totalPoints).toBe(250);
      expect(response.body.data.stats.availableRewards).toBe(2);
    });

    it('should get merchant dashboard stats', async () => {
      const mockStats = {
        totalLoyaltyCards: 3,
        totalCustomers: 150,
        totalTransactions: 500,
        totalRevenue: 12500.75,
        activeQRCodes: 8,
        monthlyGrowth: 15.5,
        topPerformingCard: {
          id: 'card-1',
          title: 'Coffee Card',
          enrollments: 75
        }
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      UserService.prototype.getMerchantDashboardStats = jest.fn().mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/users/dashboard-stats')
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.stats.totalCustomers).toBe(150);
      expect(response.body.data.stats.totalRevenue).toBe(12500.75);
      expect(response.body.data.stats.monthlyGrowth).toBe(15.5);
    });
  });

  describe('DELETE /api/users/account', () => {
    it('should deactivate user account successfully', async () => {
      const mockUser = {
        id: mockUserId,
        email: 'user@example.com',
        isActive: true
      };

      const mockDeactivatedUser = {
        ...mockUser,
        isActive: false,
        deactivatedAt: new Date()
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue(mockUser);
      UserService.prototype.deactivateAccount = jest.fn().mockResolvedValue(mockDeactivatedUser);

      const response = await request(app)
        .delete('/api/users/account')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Account deactivated successfully');
    });

    it('should return 400 for already deactivated account', async () => {
      const mockUser = {
        id: mockUserId,
        email: 'user@example.com',
        isActive: false
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue(mockUser);

      const response = await request(app)
        .delete('/api/users/account')
        .set('Authorization', customerToken)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Account is already deactivated');
    });
  });

  describe('GET /api/users (Admin only)', () => {
    it('should get all users for admin', async () => {
      const mockUsers = [
        {
          id: 'user-1',
          email: 'customer1@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'CUSTOMER',
          isActive: true,
          createdAt: new Date()
        },
        {
          id: 'user-2',
          email: 'merchant1@example.com',
          firstName: 'Jane',
          lastName: 'Smith',
          role: 'MERCHANT',
          isActive: true,
          createdAt: new Date(),
          merchant: {
            businessName: 'Coffee Shop'
          }
        }
      ];

      jwt.verify.mockReturnValue({
        id: 'admin-user-id',
        role: 'ADMIN'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-user-id',
        role: 'ADMIN'
      });

      prisma.user.findMany.mockResolvedValue(mockUsers);
      prisma.user.count.mockResolvedValue(2);

      const response = await request(app)
        .get('/api/users')
        .set('Authorization', adminToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.users).toHaveLength(2);
      expect(response.body.data.pagination.total).toBe(2);
    });

    it('should filter users by role', async () => {
      const mockCustomers = [
        {
          id: 'user-1',
          email: 'customer1@example.com',
          role: 'CUSTOMER'
        }
      ];

      jwt.verify.mockReturnValue({
        id: 'admin-user-id',
        role: 'ADMIN'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-user-id',
        role: 'ADMIN'
      });

      prisma.user.findMany.mockResolvedValue(mockCustomers);
      prisma.user.count.mockResolvedValue(1);

      const response = await request(app)
        .get('/api/users?role=CUSTOMER')
        .set('Authorization', adminToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.users[0].role).toBe('CUSTOMER');
    });

    it('should return 403 for non-admin user', async () => {
      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .get('/api/users')
        .set('Authorization', customerToken)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. Insufficient permissions.');
    });
  });
});

// UserService Unit Tests
describe('UserService', () => {
  let userService;
  const mockUserId = 'user-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockMerchantId = 'merchant-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    userService = new UserService();
  });

  describe('updateProfile', () => {
    it('should update customer profile successfully', async () => {
      const updateData = {
        firstName: 'Updated John',
        lastName: 'Updated Doe',
        phoneNumber: '+1111111111',
        preferences: {
          notifications: false
        }
      };

      const mockUser = {
        id: mockUserId,
        role: 'CUSTOMER',
        customer: {
          id: mockCustomerId
        }
      };

      const mockUpdatedUser = {
        ...mockUser,
        firstName: updateData.firstName,
        lastName: updateData.lastName,
        customer: {
          id: mockCustomerId,
          phoneNumber: updateData.phoneNumber,
          preferences: updateData.preferences
        }
      };

      prisma.user.update.mockResolvedValue(mockUpdatedUser);
      prisma.customer.update.mockResolvedValue(mockUpdatedUser.customer);

      const result = await userService.updateProfile(mockUserId, updateData);

      expect(result.firstName).toBe(updateData.firstName);
      expect(result.customer.phoneNumber).toBe(updateData.phoneNumber);
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: mockUserId },
          data: expect.objectContaining({
            firstName: updateData.firstName,
            lastName: updateData.lastName
          })
        })
      );
    });

    it('should update merchant profile successfully', async () => {
      const updateData = {
        firstName: 'Updated Jane',
        businessName: 'Updated Coffee Shop',
        businessAddress: '456 New St'
      };

      const mockUser = {
        id: mockUserId,
        role: 'MERCHANT',
        merchant: {
          id: mockMerchantId
        }
      };

      const mockUpdatedUser = {
        ...mockUser,
        firstName: updateData.firstName,
        merchant: {
          id: mockMerchantId,
          businessName: updateData.businessName,
          businessAddress: updateData.businessAddress
        }
      };

      prisma.user.update.mockResolvedValue(mockUpdatedUser);
      prisma.merchant.update.mockResolvedValue(mockUpdatedUser.merchant);

      const result = await userService.updateProfile(mockUserId, updateData);

      expect(result.firstName).toBe(updateData.firstName);
      expect(result.merchant.businessName).toBe(updateData.businessName);
    });
  });

  describe('getCustomerDashboardStats', () => {
    it('should calculate customer dashboard stats correctly', async () => {
      const mockEnrollments = [
        {
          currentPoints: 50,
          currentStamps: 3,
          loyaltyCard: {
            merchant: {
              businessType: 'RESTAURANT'
            }
          }
        },
        {
          currentPoints: 100,
          currentStamps: 7,
          loyaltyCard: {
            merchant: {
              businessType: 'RETAIL'
            }
          }
        }
      ];

      const mockTransactions = [
        { id: 'trans-1', createdAt: new Date() },
        { id: 'trans-2', createdAt: new Date() }
      ];

      prisma.customerLoyaltyCard.findMany.mockResolvedValue(mockEnrollments);
      prisma.customerLoyaltyCard.count.mockResolvedValue(2);
      prisma.transaction.findMany.mockResolvedValue(mockTransactions);
      prisma.transaction.count.mockResolvedValue(2);

      const result = await userService.getCustomerDashboardStats(mockCustomerId);

      expect(result.totalLoyaltyCards).toBe(2);
      expect(result.totalPoints).toBe(150); // 50 + 100
      expect(result.totalStamps).toBe(10); // 3 + 7
      expect(result.recentTransactions).toBe(2);
      expect(result.favoriteCategories).toContain('RESTAURANT');
      expect(result.favoriteCategories).toContain('RETAIL');
    });
  });

  describe('getMerchantDashboardStats', () => {
    it('should calculate merchant dashboard stats correctly', async () => {
      const mockLoyaltyCards = [
        { id: 'card-1', title: 'Coffee Card' },
        { id: 'card-2', title: 'Pizza Card' }
      ];

      const mockEnrollments = [
        { loyaltyCardId: 'card-1' },
        { loyaltyCardId: 'card-1' },
        { loyaltyCardId: 'card-2' }
      ];

      const mockTransactions = [
        { amount: 25.50, createdAt: new Date() },
        { amount: 15.75, createdAt: new Date() },
        { amount: 30.25, createdAt: new Date() }
      ];

      prisma.loyaltyCard.findMany.mockResolvedValue(mockLoyaltyCards);
      prisma.loyaltyCard.count.mockResolvedValue(2);
      prisma.customerLoyaltyCard.findMany.mockResolvedValue(mockEnrollments);
      prisma.customerLoyaltyCard.count.mockResolvedValue(3);
      prisma.transaction.findMany.mockResolvedValue(mockTransactions);
      prisma.transaction.count.mockResolvedValue(3);

      const result = await userService.getMerchantDashboardStats(mockMerchantId);

      expect(result.totalLoyaltyCards).toBe(2);
      expect(result.totalCustomers).toBe(3);
      expect(result.totalTransactions).toBe(3);
      expect(result.totalRevenue).toBe(71.50); // 25.50 + 15.75 + 30.25
      expect(result.topPerformingCard.title).toBe('Coffee Card'); // Has 2 enrollments
    });
  });

  describe('deactivateAccount', () => {
    it('should deactivate user account successfully', async () => {
      const mockUser = {
        id: mockUserId,
        email: 'user@example.com',
        isActive: true
      };

      const mockDeactivatedUser = {
        ...mockUser,
        isActive: false,
        deactivatedAt: new Date()
      };

      prisma.user.update.mockResolvedValue(mockDeactivatedUser);

      const result = await userService.deactivateAccount(mockUserId);

      expect(result.isActive).toBe(false);
      expect(result.deactivatedAt).toBeDefined();
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: mockUserId },
          data: expect.objectContaining({
            isActive: false,
            deactivatedAt: expect.any(Date)
          })
        })
      );
    });
  });

  describe('validateProfileUpdate', () => {
    it('should validate customer profile update data', () => {
      const validData = {
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
        preferences: {
          notifications: true
        }
      };

      const result = userService.validateProfileUpdate(validData, 'CUSTOMER');
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should validate merchant profile update data', () => {
      const validData = {
        firstName: 'Jane',
        lastName: 'Smith',
        businessName: 'Coffee Shop',
        businessAddress: '123 Main St',
        businessPhone: '+1987654321'
      };

      const result = userService.validateProfileUpdate(validData, 'MERCHANT');
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should return validation errors for invalid data', () => {
      const invalidData = {
        firstName: '', // Empty first name
        email: 'invalid-email', // Invalid email format
        phoneNumber: '123' // Invalid phone number
      };

      const result = userService.validateProfileUpdate(invalidData, 'CUSTOMER');
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('calculateGrowthRate', () => {
    it('should calculate growth rate correctly', () => {
      const currentMonthData = [1, 2, 3, 4, 5]; // Total: 15
      const previousMonthData = [1, 1, 2, 2, 2]; // Total: 8

      const growthRate = userService.calculateGrowthRate(currentMonthData, previousMonthData);
      
      // Growth rate = ((15 - 8) / 8) * 100 = 87.5%
      expect(growthRate).toBeCloseTo(87.5, 1);
    });

    it('should handle zero previous month data', () => {
      const currentMonthData = [1, 2, 3];
      const previousMonthData = [];

      const growthRate = userService.calculateGrowthRate(currentMonthData, previousMonthData);
      expect(growthRate).toBe(100); // 100% growth from zero
    });

    it('should handle negative growth', () => {
      const currentMonthData = [1, 1]; // Total: 2
      const previousMonthData = [2, 2, 2]; // Total: 6

      const growthRate = userService.calculateGrowthRate(currentMonthData, previousMonthData);
      
      // Growth rate = ((2 - 6) / 6) * 100 = -66.67%
      expect(growthRate).toBeCloseTo(-66.67, 1);
    });
  });
});