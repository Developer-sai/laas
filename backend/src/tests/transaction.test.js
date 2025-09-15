const request = require('supertest');
const app = require('../server');
const { prisma } = require('../config/database');
const jwt = require('jsonwebtoken');
const TransactionService = require('../services/transactionService');

// Mock Prisma
jest.mock('../config/database', () => ({
  prisma: {
    transaction: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn()
    },
    customerLoyaltyCard: {
      findUnique: jest.fn(),
      update: jest.fn()
    },
    loyaltyCard: {
      findUnique: jest.fn()
    },
    merchant: {
      findUnique: jest.fn()
    },
    user: {
      findUnique: jest.fn()
    },
    reward: {
      create: jest.fn()
    }
  }
}));

// Mock JWT
jest.mock('jsonwebtoken');

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: {
    logBusiness: jest.fn(),
    logError: jest.fn()
  }
}));

// Mock TransactionService
jest.mock('../services/transactionService');

describe('Transaction Routes', () => {
  let merchantToken, customerToken;
  const mockMerchantId = 'merchant-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockCardId = 'card-id-123';
  const mockTransactionId = 'transaction-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock JWT verification
    jwt.verify = jest.fn();
    
    // Create mock tokens
    merchantToken = 'Bearer merchant-jwt-token';
    customerToken = 'Bearer customer-jwt-token';
  });

  describe('POST /api/transactions', () => {
    const validTransactionData = {
      loyaltyCardId: mockCardId,
      customerId: mockCustomerId,
      type: 'PURCHASE',
      amount: 25.50,
      description: 'Coffee and pastry',
      metadata: {
        items: ['Latte', 'Croissant'],
        location: 'Downtown Store'
      }
    };

    it('should create transaction successfully for merchant', async () => {
      const mockTransaction = {
        id: mockTransactionId,
        ...validTransactionData,
        merchantId: mockMerchantId,
        status: 'COMPLETED',
        createdAt: new Date()
      };

      const mockProcessResult = {
        transaction: mockTransaction,
        pointsEarned: 25,
        stampsEarned: 1,
        rewardEarned: null,
        newBalance: {
          points: 125,
          stamps: 5
        }
      };

      // Mock authentication
      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      // Mock TransactionService
      TransactionService.prototype.processTransaction = jest.fn().mockResolvedValue(mockProcessResult);

      const response = await request(app)
        .post('/api/transactions')
        .set('Authorization', merchantToken)
        .send(validTransactionData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Transaction processed successfully');
      expect(response.body.data.transaction.id).toBe(mockTransactionId);
      expect(response.body.data.pointsEarned).toBe(25);
      expect(response.body.data.stampsEarned).toBe(1);
    });

    it('should return 400 for invalid transaction type', async () => {
      const invalidTransactionData = {
        ...validTransactionData,
        type: 'INVALID_TYPE'
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .post('/api/transactions')
        .set('Authorization', merchantToken)
        .send(invalidTransactionData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 400 for negative amount', async () => {
      const invalidTransactionData = {
        ...validTransactionData,
        amount: -10.50
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .post('/api/transactions')
        .set('Authorization', merchantToken)
        .send(invalidTransactionData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 403 for customer trying to create transaction', async () => {
      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .post('/api/transactions')
        .set('Authorization', customerToken)
        .send(validTransactionData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. Insufficient permissions.');
    });

    it('should handle transaction service errors', async () => {
      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      TransactionService.prototype.processTransaction = jest.fn().mockRejectedValue(
        new Error('Customer not enrolled in loyalty program')
      );

      const response = await request(app)
        .post('/api/transactions')
        .set('Authorization', merchantToken)
        .send(validTransactionData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Customer not enrolled in loyalty program');
    });
  });

  describe('GET /api/transactions', () => {
    it('should get merchant transactions', async () => {
      const mockTransactions = [
        {
          id: 'trans-1',
          type: 'PURCHASE',
          amount: 25.50,
          status: 'COMPLETED',
          createdAt: new Date(),
          customer: {
            user: {
              firstName: 'John',
              lastName: 'Doe',
              email: 'john@example.com'
            }
          },
          loyaltyCard: {
            title: 'Coffee Card'
          }
        },
        {
          id: 'trans-2',
          type: 'REDEMPTION',
          amount: 0,
          status: 'COMPLETED',
          createdAt: new Date(),
          customer: {
            user: {
              firstName: 'Jane',
              lastName: 'Smith',
              email: 'jane@example.com'
            }
          },
          loyaltyCard: {
            title: 'Pizza Card'
          }
        }
      ];

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.transaction.findMany.mockResolvedValue(mockTransactions);
      prisma.transaction.count.mockResolvedValue(2);

      const response = await request(app)
        .get('/api/transactions')
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.transactions).toHaveLength(2);
      expect(response.body.data.pagination.total).toBe(2);
      expect(response.body.data.transactions[0].customer.user.firstName).toBe('John');
    });

    it('should get customer transactions', async () => {
      const mockTransactions = [
        {
          id: 'trans-1',
          type: 'PURCHASE',
          amount: 25.50,
          pointsEarned: 25,
          stampsEarned: 1,
          status: 'COMPLETED',
          createdAt: new Date(),
          loyaltyCard: {
            title: 'Coffee Card',
            merchant: {
              businessName: 'Coffee Shop'
            }
          }
        }
      ];

      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.transaction.findMany.mockResolvedValue(mockTransactions);
      prisma.transaction.count.mockResolvedValue(1);

      const response = await request(app)
        .get('/api/transactions')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.transactions).toHaveLength(1);
      expect(response.body.data.transactions[0].pointsEarned).toBe(25);
      expect(response.body.data.transactions[0].loyaltyCard.merchant.businessName).toBe('Coffee Shop');
    });

    it('should filter transactions by type', async () => {
      const mockTransactions = [
        {
          id: 'trans-1',
          type: 'PURCHASE',
          amount: 25.50,
          status: 'COMPLETED'
        }
      ];

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.transaction.findMany.mockResolvedValue(mockTransactions);
      prisma.transaction.count.mockResolvedValue(1);

      const response = await request(app)
        .get('/api/transactions?type=PURCHASE')
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.transactions).toHaveLength(1);
      expect(response.body.data.transactions[0].type).toBe('PURCHASE');
    });

    it('should filter transactions by date range', async () => {
      const startDate = '2024-01-01';
      const endDate = '2024-01-31';

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.transaction.findMany.mockResolvedValue([]);
      prisma.transaction.count.mockResolvedValue(0);

      const response = await request(app)
        .get(`/api/transactions?startDate=${startDate}&endDate=${endDate}`)
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            createdAt: {
              gte: new Date(startDate),
              lte: new Date(endDate)
            }
          })
        })
      );
    });
  });

  describe('GET /api/transactions/:id', () => {
    it('should get transaction details for merchant', async () => {
      const mockTransaction = {
        id: mockTransactionId,
        type: 'PURCHASE',
        amount: 25.50,
        pointsEarned: 25,
        stampsEarned: 1,
        status: 'COMPLETED',
        description: 'Coffee and pastry',
        metadata: {
          items: ['Latte', 'Croissant']
        },
        merchantId: mockMerchantId,
        createdAt: new Date(),
        customer: {
          user: {
            firstName: 'John',
            lastName: 'Doe',
            email: 'john@example.com'
          }
        },
        loyaltyCard: {
          title: 'Coffee Card'
        }
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.transaction.findUnique.mockResolvedValue(mockTransaction);

      const response = await request(app)
        .get(`/api/transactions/${mockTransactionId}`)
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.transaction.id).toBe(mockTransactionId);
      expect(response.body.data.transaction.amount).toBe(25.50);
      expect(response.body.data.transaction.customer.user.firstName).toBe('John');
    });

    it('should get transaction details for customer', async () => {
      const mockTransaction = {
        id: mockTransactionId,
        type: 'PURCHASE',
        amount: 25.50,
        pointsEarned: 25,
        customerId: mockCustomerId,
        loyaltyCard: {
          title: 'Coffee Card',
          merchant: {
            businessName: 'Coffee Shop'
          }
        }
      };

      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.transaction.findUnique.mockResolvedValue(mockTransaction);

      const response = await request(app)
        .get(`/api/transactions/${mockTransactionId}`)
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.transaction.id).toBe(mockTransactionId);
      expect(response.body.data.transaction.loyaltyCard.merchant.businessName).toBe('Coffee Shop');
    });

    it('should return 404 for non-existent transaction', async () => {
      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.transaction.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/transactions/non-existent-id')
        .set('Authorization', merchantToken)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Transaction not found');
    });

    it('should return 403 for unauthorized access', async () => {
      const mockTransaction = {
        id: mockTransactionId,
        merchantId: 'different-merchant-id',
        customerId: 'different-customer-id'
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.transaction.findUnique.mockResolvedValue(mockTransaction);

      const response = await request(app)
        .get(`/api/transactions/${mockTransactionId}`)
        .set('Authorization', merchantToken)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. You can only view your own transactions.');
    });
  });

  describe('PUT /api/transactions/:id/status', () => {
    const statusUpdateData = {
      status: 'REFUNDED',
      reason: 'Customer requested refund'
    };

    it('should update transaction status successfully', async () => {
      const mockTransaction = {
        id: mockTransactionId,
        merchantId: mockMerchantId,
        status: 'COMPLETED',
        type: 'PURCHASE',
        amount: 25.50
      };

      const mockUpdatedTransaction = {
        ...mockTransaction,
        status: 'REFUNDED',
        updatedAt: new Date()
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.transaction.findUnique.mockResolvedValue(mockTransaction);
      prisma.transaction.update.mockResolvedValue(mockUpdatedTransaction);

      const response = await request(app)
        .put(`/api/transactions/${mockTransactionId}/status`)
        .set('Authorization', merchantToken)
        .send(statusUpdateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Transaction status updated successfully');
      expect(response.body.data.transaction.status).toBe('REFUNDED');
    });

    it('should return 400 for invalid status', async () => {
      const invalidStatusData = {
        status: 'INVALID_STATUS'
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .put(`/api/transactions/${mockTransactionId}/status`)
        .set('Authorization', merchantToken)
        .send(invalidStatusData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 403 for customer trying to update status', async () => {
      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .put(`/api/transactions/${mockTransactionId}/status`)
        .set('Authorization', customerToken)
        .send(statusUpdateData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. Insufficient permissions.');
    });
  });
});

// TransactionService Unit Tests
describe('TransactionService', () => {
  let transactionService;
  const mockMerchantId = 'merchant-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockCardId = 'card-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    transactionService = new TransactionService();
  });

  describe('processTransaction', () => {
    const transactionData = {
      loyaltyCardId: mockCardId,
      customerId: mockCustomerId,
      merchantId: mockMerchantId,
      type: 'PURCHASE',
      amount: 25.50,
      description: 'Coffee purchase'
    };

    it('should process purchase transaction with points', async () => {
      const mockLoyaltyCard = {
        id: mockCardId,
        type: 'POINTS',
        pointsPerDollar: 1,
        rewardThreshold: 100,
        merchantId: mockMerchantId
      };

      const mockEnrollment = {
        id: 'enrollment-id',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId,
        currentPoints: 50,
        currentStamps: 0
      };

      const mockTransaction = {
        id: 'transaction-id',
        ...transactionData,
        pointsEarned: 25,
        stampsEarned: 0,
        status: 'COMPLETED'
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(mockEnrollment);
      prisma.transaction.create.mockResolvedValue(mockTransaction);
      prisma.customerLoyaltyCard.update.mockResolvedValue({
        ...mockEnrollment,
        currentPoints: 75
      });

      const result = await transactionService.processTransaction(transactionData);

      expect(result.transaction.id).toBe('transaction-id');
      expect(result.pointsEarned).toBe(25);
      expect(result.stampsEarned).toBe(0);
      expect(result.newBalance.points).toBe(75);
      expect(result.rewardEarned).toBeNull();
    });

    it('should process purchase transaction with stamps', async () => {
      const mockLoyaltyCard = {
        id: mockCardId,
        type: 'STAMP',
        stampsRequired: 10,
        merchantId: mockMerchantId
      };

      const mockEnrollment = {
        id: 'enrollment-id',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId,
        currentPoints: 0,
        currentStamps: 5
      };

      const mockTransaction = {
        id: 'transaction-id',
        ...transactionData,
        pointsEarned: 0,
        stampsEarned: 1,
        status: 'COMPLETED'
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(mockEnrollment);
      prisma.transaction.create.mockResolvedValue(mockTransaction);
      prisma.customerLoyaltyCard.update.mockResolvedValue({
        ...mockEnrollment,
        currentStamps: 6
      });

      const result = await transactionService.processTransaction(transactionData);

      expect(result.transaction.id).toBe('transaction-id');
      expect(result.pointsEarned).toBe(0);
      expect(result.stampsEarned).toBe(1);
      expect(result.newBalance.stamps).toBe(6);
    });

    it('should award reward when threshold is reached', async () => {
      const mockLoyaltyCard = {
        id: mockCardId,
        type: 'POINTS',
        pointsPerDollar: 1,
        rewardThreshold: 100,
        rewardDescription: 'Free coffee',
        merchantId: mockMerchantId
      };

      const mockEnrollment = {
        id: 'enrollment-id',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId,
        currentPoints: 90,
        currentStamps: 0
      };

      const mockTransaction = {
        id: 'transaction-id',
        ...transactionData,
        pointsEarned: 25,
        status: 'COMPLETED'
      };

      const mockReward = {
        id: 'reward-id',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId,
        description: 'Free coffee',
        status: 'AVAILABLE'
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(mockEnrollment);
      prisma.transaction.create.mockResolvedValue(mockTransaction);
      prisma.reward.create.mockResolvedValue(mockReward);
      prisma.customerLoyaltyCard.update.mockResolvedValue({
        ...mockEnrollment,
        currentPoints: 15 // 115 - 100 (reward threshold)
      });

      const result = await transactionService.processTransaction(transactionData);

      expect(result.rewardEarned).toEqual(mockReward);
      expect(result.newBalance.points).toBe(15);
    });

    it('should throw error for non-existent loyalty card', async () => {
      prisma.loyaltyCard.findUnique.mockResolvedValue(null);

      await expect(transactionService.processTransaction(transactionData))
        .rejects.toThrow('Loyalty card not found');
    });

    it('should throw error for customer not enrolled', async () => {
      const mockLoyaltyCard = {
        id: mockCardId,
        type: 'POINTS',
        merchantId: mockMerchantId
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(null);

      await expect(transactionService.processTransaction(transactionData))
        .rejects.toThrow('Customer not enrolled in loyalty program');
    });

    it('should throw error for merchant mismatch', async () => {
      const mockLoyaltyCard = {
        id: mockCardId,
        type: 'POINTS',
        merchantId: 'different-merchant-id'
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);

      await expect(transactionService.processTransaction(transactionData))
        .rejects.toThrow('Loyalty card does not belong to this merchant');
    });
  });

  describe('calculateRewards', () => {
    it('should calculate points correctly', () => {
      const loyaltyCard = {
        type: 'POINTS',
        pointsPerDollar: 2
      };

      const result = transactionService.calculateRewards(loyaltyCard, 25.50);

      expect(result.pointsEarned).toBe(51); // 25.50 * 2
      expect(result.stampsEarned).toBe(0);
    });

    it('should calculate stamps correctly', () => {
      const loyaltyCard = {
        type: 'STAMP'
      };

      const result = transactionService.calculateRewards(loyaltyCard, 25.50);

      expect(result.pointsEarned).toBe(0);
      expect(result.stampsEarned).toBe(1);
    });

    it('should handle minimum purchase requirement', () => {
      const loyaltyCard = {
        type: 'STAMP',
        minimumPurchase: 10.00
      };

      const resultBelow = transactionService.calculateRewards(loyaltyCard, 5.00);
      const resultAbove = transactionService.calculateRewards(loyaltyCard, 15.00);

      expect(resultBelow.stampsEarned).toBe(0);
      expect(resultAbove.stampsEarned).toBe(1);
    });
  });
});