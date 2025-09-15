const request = require('supertest');
const app = require('../server');
const { prisma } = require('../config/database');
const jwt = require('jsonwebtoken');

// Mock Prisma
jest.mock('../config/database', () => ({
  prisma: {
    loyaltyCard: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn()
    },
    customerLoyaltyCard: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn()
    },
    merchant: {
      findUnique: jest.fn()
    },
    user: {
      findUnique: jest.fn()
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

describe('Loyalty Card Routes', () => {
  let merchantToken, customerToken;
  const mockMerchantId = 'merchant-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockCardId = 'card-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock JWT verification
    jwt.verify = jest.fn();
    
    // Create mock tokens
    merchantToken = 'Bearer merchant-jwt-token';
    customerToken = 'Bearer customer-jwt-token';
  });

  describe('POST /api/loyalty-cards', () => {
    const validCardData = {
      title: 'Coffee Loyalty Card',
      description: 'Get a free coffee after 10 purchases',
      type: 'STAMP',
      stampsRequired: 10,
      rewardDescription: 'Free medium coffee',
      termsAndConditions: 'Valid for 1 year from issue date'
    };

    it('should create loyalty card successfully for merchant', async () => {
      const mockMerchant = {
        id: mockMerchantId,
        userId: 'user-id-123',
        isVerified: true
      };

      const mockCreatedCard = {
        id: mockCardId,
        ...validCardData,
        merchantId: mockMerchantId,
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Mock authentication
      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        isActive: true,
        merchant: mockMerchant
      });

      prisma.loyaltyCard.create.mockResolvedValue(mockCreatedCard);

      const response = await request(app)
        .post('/api/loyalty-cards')
        .set('Authorization', merchantToken)
        .send(validCardData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Loyalty card created successfully');
      expect(response.body.data.loyaltyCard.title).toBe(validCardData.title);
      expect(response.body.data.loyaltyCard.type).toBe(validCardData.type);
    });

    it('should return 400 for invalid card type', async () => {
      const invalidCardData = {
        ...validCardData,
        type: 'INVALID_TYPE'
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .post('/api/loyalty-cards')
        .set('Authorization', merchantToken)
        .send(invalidCardData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 400 for missing required fields', async () => {
      const incompleteCardData = {
        title: 'Incomplete Card'
        // Missing required fields
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .post('/api/loyalty-cards')
        .set('Authorization', merchantToken)
        .send(incompleteCardData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 403 for customer trying to create card', async () => {
      jwt.verify.mockReturnValue({
        id: 'customer-id-123',
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .post('/api/loyalty-cards')
        .set('Authorization', customerToken)
        .send(validCardData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. Insufficient permissions.');
    });
  });

  describe('GET /api/loyalty-cards', () => {
    it('should get merchant loyalty cards', async () => {
      const mockCards = [
        {
          id: 'card-1',
          title: 'Coffee Card',
          type: 'STAMP',
          status: 'ACTIVE',
          merchantId: mockMerchantId,
          _count: {
            customerLoyaltyCards: 25
          }
        },
        {
          id: 'card-2',
          title: 'Pizza Card',
          type: 'POINTS',
          status: 'ACTIVE',
          merchantId: mockMerchantId,
          _count: {
            customerLoyaltyCards: 15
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

      prisma.loyaltyCard.findMany.mockResolvedValue(mockCards);
      prisma.loyaltyCard.count.mockResolvedValue(2);

      const response = await request(app)
        .get('/api/loyalty-cards')
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.loyaltyCards).toHaveLength(2);
      expect(response.body.data.pagination.total).toBe(2);
    });

    it('should get customer enrolled cards', async () => {
      const mockEnrolledCards = [
        {
          id: 'enrollment-1',
          currentPoints: 50,
          currentStamps: 3,
          loyaltyCard: {
            id: 'card-1',
            title: 'Coffee Card',
            type: 'STAMP',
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

      prisma.customerLoyaltyCard.findMany.mockResolvedValue(mockEnrolledCards);
      prisma.customerLoyaltyCard.count.mockResolvedValue(1);

      const response = await request(app)
        .get('/api/loyalty-cards')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.loyaltyCards).toHaveLength(1);
      expect(response.body.data.loyaltyCards[0].currentPoints).toBe(50);
    });
  });

  describe('GET /api/loyalty-cards/:id', () => {
    it('should get loyalty card details for merchant', async () => {
      const mockCard = {
        id: mockCardId,
        title: 'Coffee Card',
        description: 'Get free coffee',
        type: 'STAMP',
        stampsRequired: 10,
        merchantId: mockMerchantId,
        status: 'ACTIVE',
        _count: {
          customerLoyaltyCards: 25
        },
        merchant: {
          businessName: 'Coffee Shop'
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

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);

      const response = await request(app)
        .get(`/api/loyalty-cards/${mockCardId}`)
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.loyaltyCard.id).toBe(mockCardId);
      expect(response.body.data.loyaltyCard.title).toBe('Coffee Card');
    });

    it('should return 404 for non-existent card', async () => {
      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      prisma.loyaltyCard.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/loyalty-cards/non-existent-id')
        .set('Authorization', merchantToken)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Loyalty card not found');
    });
  });

  describe('PUT /api/loyalty-cards/:id', () => {
    const updateData = {
      title: 'Updated Coffee Card',
      description: 'Updated description',
      stampsRequired: 12
    };

    it('should update loyalty card successfully', async () => {
      const mockCard = {
        id: mockCardId,
        merchantId: mockMerchantId,
        title: 'Coffee Card',
        status: 'ACTIVE'
      };

      const mockUpdatedCard = {
        ...mockCard,
        ...updateData,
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

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);
      prisma.loyaltyCard.update.mockResolvedValue(mockUpdatedCard);

      const response = await request(app)
        .put(`/api/loyalty-cards/${mockCardId}`)
        .set('Authorization', merchantToken)
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.loyaltyCard.title).toBe(updateData.title);
      expect(response.body.data.loyaltyCard.stampsRequired).toBe(updateData.stampsRequired);
    });

    it('should return 403 for unauthorized merchant', async () => {
      const mockCard = {
        id: mockCardId,
        merchantId: 'different-merchant-id',
        title: 'Coffee Card'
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

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);

      const response = await request(app)
        .put(`/api/loyalty-cards/${mockCardId}`)
        .set('Authorization', merchantToken)
        .send(updateData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. You can only manage your own loyalty cards.');
    });
  });

  describe('DELETE /api/loyalty-cards/:id', () => {
    it('should delete loyalty card successfully', async () => {
      const mockCard = {
        id: mockCardId,
        merchantId: mockMerchantId,
        title: 'Coffee Card',
        status: 'ACTIVE'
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

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);
      prisma.loyaltyCard.update.mockResolvedValue({
        ...mockCard,
        status: 'DELETED',
        deletedAt: new Date()
      });

      const response = await request(app)
        .delete(`/api/loyalty-cards/${mockCardId}`)
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Loyalty card deleted successfully');
    });

    it('should return 400 for already deleted card', async () => {
      const mockCard = {
        id: mockCardId,
        merchantId: mockMerchantId,
        title: 'Coffee Card',
        status: 'DELETED'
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

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);

      const response = await request(app)
        .delete(`/api/loyalty-cards/${mockCardId}`)
        .set('Authorization', merchantToken)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Loyalty card is already deleted');
    });
  });

  describe('POST /api/loyalty-cards/:id/join', () => {
    it('should allow customer to join loyalty card', async () => {
      const mockCard = {
        id: mockCardId,
        title: 'Coffee Card',
        status: 'ACTIVE',
        merchantId: mockMerchantId
      };

      const mockEnrollment = {
        id: 'enrollment-id',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId,
        currentPoints: 0,
        currentStamps: 0,
        joinedAt: new Date()
      };

      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(null); // Not already enrolled
      prisma.customerLoyaltyCard.create.mockResolvedValue(mockEnrollment);

      const response = await request(app)
        .post(`/api/loyalty-cards/${mockCardId}/join`)
        .set('Authorization', customerToken)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Successfully joined loyalty program');
      expect(response.body.data.enrollment.customerId).toBe(mockCustomerId);
    });

    it('should return 409 if customer already enrolled', async () => {
      const mockCard = {
        id: mockCardId,
        title: 'Coffee Card',
        status: 'ACTIVE'
      };

      const existingEnrollment = {
        id: 'existing-enrollment',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId
      };

      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(existingEnrollment);

      const response = await request(app)
        .post(`/api/loyalty-cards/${mockCardId}/join`)
        .set('Authorization', customerToken)
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('You are already enrolled in this loyalty program');
    });

    it('should return 400 for inactive loyalty card', async () => {
      const mockCard = {
        id: mockCardId,
        title: 'Coffee Card',
        status: 'INACTIVE'
      };

      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockCard);

      const response = await request(app)
        .post(`/api/loyalty-cards/${mockCardId}/join`)
        .set('Authorization', customerToken)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('This loyalty program is not currently active');
    });
  });
});