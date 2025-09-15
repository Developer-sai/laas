const request = require('supertest');
const app = require('../server');
const { prisma } = require('../config/database');
const jwt = require('jsonwebtoken');
const QRCodeService = require('../services/qrCodeService');
const QRCode = require('qrcode');
const crypto = require('crypto');

// Mock dependencies
jest.mock('../config/database', () => ({
  prisma: {
    qrCode: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn()
    },
    loyaltyCard: {
      findUnique: jest.fn()
    },
    customerLoyaltyCard: {
      findUnique: jest.fn(),
      create: jest.fn()
    },
    merchant: {
      findUnique: jest.fn()
    },
    user: {
      findUnique: jest.fn()
    }
  }
}));

jest.mock('jsonwebtoken');
jest.mock('qrcode');
jest.mock('crypto');

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: {
    logBusiness: jest.fn(),
    logError: jest.fn()
  }
}));

// Mock QRCodeService
jest.mock('../services/qrCodeService');

describe('QR Code Routes', () => {
  let merchantToken, customerToken, adminToken;
  const mockMerchantId = 'merchant-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockCardId = 'card-id-123';
  const mockQRCodeId = 'qr-code-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock JWT verification
    jwt.verify = jest.fn();
    
    // Create mock tokens
    merchantToken = 'Bearer merchant-jwt-token';
    customerToken = 'Bearer customer-jwt-token';
    adminToken = 'Bearer admin-jwt-token';
  });

  describe('POST /api/qr-codes/generate', () => {
    const validQRData = {
      loyaltyCardId: mockCardId,
      type: 'ENROLLMENT',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours from now
      customization: {
        size: 200,
        color: '#000000',
        backgroundColor: '#FFFFFF'
      }
    };

    it('should generate QR code successfully for merchant', async () => {
      const mockQRCode = {
        id: mockQRCodeId,
        code: 'generated-qr-code-data',
        type: 'ENROLLMENT',
        loyaltyCardId: mockCardId,
        merchantId: mockMerchantId,
        isActive: true,
        expiresAt: new Date(validQRData.expiresAt),
        createdAt: new Date()
      };

      const mockQRCodeImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...';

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

      // Mock QRCodeService
      QRCodeService.prototype.generateQRCode = jest.fn().mockResolvedValue({
        qrCode: mockQRCode,
        qrCodeImage: mockQRCodeImage
      });

      const response = await request(app)
        .post('/api/qr-codes/generate')
        .set('Authorization', merchantToken)
        .send(validQRData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('QR code generated successfully');
      expect(response.body.data.qrCode.id).toBe(mockQRCodeId);
      expect(response.body.data.qrCodeImage).toBe(mockQRCodeImage);
    });

    it('should return 400 for invalid QR code type', async () => {
      const invalidQRData = {
        ...validQRData,
        type: 'INVALID_TYPE'
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .post('/api/qr-codes/generate')
        .set('Authorization', merchantToken)
        .send(invalidQRData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 400 for past expiry date', async () => {
      const invalidQRData = {
        ...validQRData,
        expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() // 24 hours ago
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .post('/api/qr-codes/generate')
        .set('Authorization', merchantToken)
        .send(invalidQRData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 403 for customer trying to generate QR code', async () => {
      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .post('/api/qr-codes/generate')
        .set('Authorization', customerToken)
        .send(validQRData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. Insufficient permissions.');
    });
  });

  describe('POST /api/qr-codes/scan', () => {
    const validScanData = {
      qrCodeData: 'encoded-qr-code-data',
      location: {
        latitude: 40.7128,
        longitude: -74.0060
      }
    };

    it('should scan QR code successfully for customer enrollment', async () => {
      const mockScanResult = {
        success: true,
        type: 'ENROLLMENT',
        loyaltyCard: {
          id: mockCardId,
          title: 'Coffee Loyalty Card',
          description: 'Get free coffee after 10 purchases',
          merchant: {
            businessName: 'Coffee Shop'
          }
        },
        enrollment: {
          id: 'enrollment-id',
          customerId: mockCustomerId,
          loyaltyCardId: mockCardId,
          currentPoints: 0,
          currentStamps: 0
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

      QRCodeService.prototype.processQRCodeScan = jest.fn().mockResolvedValue(mockScanResult);

      const response = await request(app)
        .post('/api/qr-codes/scan')
        .set('Authorization', customerToken)
        .send(validScanData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('QR code scanned successfully');
      expect(response.body.data.type).toBe('ENROLLMENT');
      expect(response.body.data.loyaltyCard.title).toBe('Coffee Loyalty Card');
    });

    it('should handle invalid QR code', async () => {
      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      QRCodeService.prototype.processQRCodeScan = jest.fn().mockRejectedValue(
        new Error('Invalid or expired QR code')
      );

      const response = await request(app)
        .post('/api/qr-codes/scan')
        .set('Authorization', customerToken)
        .send(validScanData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid or expired QR code');
    });

    it('should return 400 for missing QR code data', async () => {
      const invalidScanData = {
        location: validScanData.location
        // Missing qrCodeData
      };

      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .post('/api/qr-codes/scan')
        .set('Authorization', customerToken)
        .send(invalidScanData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });
  });

  describe('POST /api/qr-codes/generate/custom', () => {
    const validCustomQRData = {
      data: 'https://example.com/promotion',
      title: 'Special Promotion',
      description: '20% off all items',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days from now
      customization: {
        size: 300,
        color: '#FF0000'
      }
    };

    it('should generate custom QR code for merchant', async () => {
      const mockCustomQRCode = {
        id: 'custom-qr-id',
        code: 'custom-qr-code-data',
        type: 'CUSTOM',
        data: validCustomQRData.data,
        title: validCustomQRData.title,
        merchantId: mockMerchantId,
        isActive: true
      };

      const mockQRCodeImage = 'data:image/png;base64,custom-qr-image...';

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      QRCodeService.prototype.generateCustomQRCode = jest.fn().mockResolvedValue({
        qrCode: mockCustomQRCode,
        qrCodeImage: mockQRCodeImage
      });

      const response = await request(app)
        .post('/api/qr-codes/generate/custom')
        .set('Authorization', merchantToken)
        .send(validCustomQRData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.qrCode.title).toBe(validCustomQRData.title);
      expect(response.body.data.qrCodeImage).toBe(mockQRCodeImage);
    });

    it('should return 400 for invalid URL in custom data', async () => {
      const invalidCustomQRData = {
        ...validCustomQRData,
        data: 'not-a-valid-url'
      };

      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      const response = await request(app)
        .post('/api/qr-codes/generate/custom')
        .set('Authorization', merchantToken)
        .send(invalidCustomQRData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });
  });

  describe('GET /api/qr-codes', () => {
    it('should get merchant QR codes', async () => {
      const mockQRCodes = [
        {
          id: 'qr-1',
          type: 'ENROLLMENT',
          isActive: true,
          scansCount: 25,
          createdAt: new Date(),
          loyaltyCard: {
            title: 'Coffee Card'
          }
        },
        {
          id: 'qr-2',
          type: 'CUSTOM',
          title: 'Promotion QR',
          isActive: true,
          scansCount: 10,
          createdAt: new Date()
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

      prisma.qrCode.findMany.mockResolvedValue(mockQRCodes);
      prisma.qrCode.count.mockResolvedValue(2);

      const response = await request(app)
        .get('/api/qr-codes')
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.qrCodes).toHaveLength(2);
      expect(response.body.data.pagination.total).toBe(2);
    });

    it('should filter QR codes by type', async () => {
      const mockQRCodes = [
        {
          id: 'qr-1',
          type: 'ENROLLMENT',
          isActive: true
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

      prisma.qrCode.findMany.mockResolvedValue(mockQRCodes);
      prisma.qrCode.count.mockResolvedValue(1);

      const response = await request(app)
        .get('/api/qr-codes?type=ENROLLMENT')
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.qrCodes[0].type).toBe('ENROLLMENT');
    });
  });

  describe('GET /api/qr-codes/:id/analytics', () => {
    it('should get QR code analytics for merchant', async () => {
      const mockAnalytics = {
        qrCode: {
          id: mockQRCodeId,
          type: 'ENROLLMENT',
          scansCount: 50,
          createdAt: new Date()
        },
        analytics: {
          totalScans: 50,
          uniqueScans: 35,
          scansByDay: [
            { date: '2024-01-01', scans: 10 },
            { date: '2024-01-02', scans: 15 }
          ],
          scansByLocation: [
            { city: 'New York', scans: 30 },
            { city: 'Boston', scans: 20 }
          ],
          conversionRate: 0.7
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

      QRCodeService.prototype.getQRCodeAnalytics = jest.fn().mockResolvedValue(mockAnalytics);

      const response = await request(app)
        .get(`/api/qr-codes/${mockQRCodeId}/analytics`)
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.analytics.totalScans).toBe(50);
      expect(response.body.data.analytics.conversionRate).toBe(0.7);
    });

    it('should return 403 for customer trying to access analytics', async () => {
      jwt.verify.mockReturnValue({
        id: mockCustomerId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .get(`/api/qr-codes/${mockQRCodeId}/analytics`)
        .set('Authorization', customerToken)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. Insufficient permissions.');
    });
  });

  describe('PUT /api/qr-codes/:id/deactivate', () => {
    it('should deactivate QR code successfully', async () => {
      const mockQRCode = {
        id: mockQRCodeId,
        merchantId: mockMerchantId,
        isActive: true
      };

      const mockDeactivatedQRCode = {
        ...mockQRCode,
        isActive: false,
        deactivatedAt: new Date()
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

      QRCodeService.prototype.deactivateQRCode = jest.fn().mockResolvedValue(mockDeactivatedQRCode);

      const response = await request(app)
        .put(`/api/qr-codes/${mockQRCodeId}/deactivate`)
        .set('Authorization', merchantToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('QR code deactivated successfully');
      expect(response.body.data.qrCode.isActive).toBe(false);
    });

    it('should return 404 for non-existent QR code', async () => {
      jwt.verify.mockReturnValue({
        id: 'user-id-123',
        role: 'MERCHANT'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id-123',
        role: 'MERCHANT',
        merchant: { id: mockMerchantId }
      });

      QRCodeService.prototype.deactivateQRCode = jest.fn().mockRejectedValue(
        new Error('QR code not found')
      );

      const response = await request(app)
        .put('/api/qr-codes/non-existent-id/deactivate')
        .set('Authorization', merchantToken)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('QR code not found');
    });
  });
});

// QRCodeService Unit Tests
describe('QRCodeService', () => {
  let qrCodeService;
  const mockMerchantId = 'merchant-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockCardId = 'card-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    qrCodeService = new QRCodeService();
  });

  describe('generateQRCode', () => {
    const qrCodeData = {
      loyaltyCardId: mockCardId,
      merchantId: mockMerchantId,
      type: 'ENROLLMENT',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      customization: {
        size: 200,
        color: '#000000'
      }
    };

    it('should generate QR code successfully', async () => {
      const mockLoyaltyCard = {
        id: mockCardId,
        title: 'Coffee Card',
        merchantId: mockMerchantId,
        status: 'ACTIVE'
      };

      const mockGeneratedCode = 'generated-unique-code';
      const mockQRCodeImage = 'data:image/png;base64,mock-image';
      const mockCreatedQRCode = {
        id: 'qr-code-id',
        code: mockGeneratedCode,
        type: 'ENROLLMENT',
        loyaltyCardId: mockCardId,
        merchantId: mockMerchantId,
        isActive: true,
        expiresAt: qrCodeData.expiresAt
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);
      crypto.randomBytes = jest.fn().mockReturnValue({
        toString: jest.fn().mockReturnValue(mockGeneratedCode)
      });
      QRCode.toDataURL = jest.fn().mockResolvedValue(mockQRCodeImage);
      prisma.qrCode.create.mockResolvedValue(mockCreatedQRCode);

      const result = await qrCodeService.generateQRCode(qrCodeData);

      expect(result.qrCode.id).toBe('qr-code-id');
      expect(result.qrCodeImage).toBe(mockQRCodeImage);
      expect(prisma.qrCode.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            code: mockGeneratedCode,
            type: 'ENROLLMENT',
            loyaltyCardId: mockCardId,
            merchantId: mockMerchantId
          })
        })
      );
    });

    it('should throw error for non-existent loyalty card', async () => {
      prisma.loyaltyCard.findUnique.mockResolvedValue(null);

      await expect(qrCodeService.generateQRCode(qrCodeData))
        .rejects.toThrow('Loyalty card not found');
    });

    it('should throw error for inactive loyalty card', async () => {
      const mockInactiveLoyaltyCard = {
        id: mockCardId,
        status: 'INACTIVE',
        merchantId: mockMerchantId
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockInactiveLoyaltyCard);

      await expect(qrCodeService.generateQRCode(qrCodeData))
        .rejects.toThrow('Loyalty card is not active');
    });

    it('should throw error for merchant mismatch', async () => {
      const mockLoyaltyCard = {
        id: mockCardId,
        merchantId: 'different-merchant-id',
        status: 'ACTIVE'
      };

      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);

      await expect(qrCodeService.generateQRCode(qrCodeData))
        .rejects.toThrow('Loyalty card does not belong to this merchant');
    });
  });

  describe('processQRCodeScan', () => {
    const scanData = {
      qrCodeData: 'encoded-qr-data',
      customerId: mockCustomerId,
      location: {
        latitude: 40.7128,
        longitude: -74.0060
      }
    };

    it('should process enrollment QR code scan successfully', async () => {
      const mockQRCode = {
        id: 'qr-code-id',
        code: 'decoded-qr-code',
        type: 'ENROLLMENT',
        loyaltyCardId: mockCardId,
        merchantId: mockMerchantId,
        isActive: true,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const mockLoyaltyCard = {
        id: mockCardId,
        title: 'Coffee Card',
        description: 'Get free coffee',
        merchant: {
          businessName: 'Coffee Shop'
        }
      };

      const mockEnrollment = {
        id: 'enrollment-id',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId,
        currentPoints: 0,
        currentStamps: 0
      };

      // Mock QR code validation and decoding
      qrCodeService.validateAndDecodeQRCode = jest.fn().mockResolvedValue(mockQRCode);
      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(null); // Not enrolled yet
      prisma.customerLoyaltyCard.create.mockResolvedValue(mockEnrollment);

      const result = await qrCodeService.processQRCodeScan(scanData);

      expect(result.success).toBe(true);
      expect(result.type).toBe('ENROLLMENT');
      expect(result.loyaltyCard.title).toBe('Coffee Card');
      expect(result.enrollment.customerId).toBe(mockCustomerId);
    });

    it('should handle already enrolled customer', async () => {
      const mockQRCode = {
        id: 'qr-code-id',
        type: 'ENROLLMENT',
        loyaltyCardId: mockCardId,
        isActive: true,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const mockLoyaltyCard = {
        id: mockCardId,
        title: 'Coffee Card'
      };

      const existingEnrollment = {
        id: 'existing-enrollment',
        customerId: mockCustomerId,
        loyaltyCardId: mockCardId
      };

      qrCodeService.validateAndDecodeQRCode = jest.fn().mockResolvedValue(mockQRCode);
      prisma.loyaltyCard.findUnique.mockResolvedValue(mockLoyaltyCard);
      prisma.customerLoyaltyCard.findUnique.mockResolvedValue(existingEnrollment);

      await expect(qrCodeService.processQRCodeScan(scanData))
        .rejects.toThrow('Customer is already enrolled in this loyalty program');
    });

    it('should handle expired QR code', async () => {
      const mockExpiredQRCode = {
        id: 'qr-code-id',
        type: 'ENROLLMENT',
        isActive: true,
        expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000) // Expired
      };

      qrCodeService.validateAndDecodeQRCode = jest.fn().mockResolvedValue(mockExpiredQRCode);

      await expect(qrCodeService.processQRCodeScan(scanData))
        .rejects.toThrow('QR code has expired');
    });

    it('should handle inactive QR code', async () => {
      const mockInactiveQRCode = {
        id: 'qr-code-id',
        type: 'ENROLLMENT',
        isActive: false,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      qrCodeService.validateAndDecodeQRCode = jest.fn().mockResolvedValue(mockInactiveQRCode);

      await expect(qrCodeService.processQRCodeScan(scanData))
        .rejects.toThrow('QR code is not active');
    });
  });

  describe('validateAndDecodeQRCode', () => {
    it('should validate and decode QR code successfully', async () => {
      const qrCodeData = 'encoded-qr-data';
      const decodedCode = 'decoded-qr-code';
      const mockQRCode = {
        id: 'qr-code-id',
        code: decodedCode,
        type: 'ENROLLMENT',
        isActive: true
      };

      // Mock base64 decoding
      Buffer.from = jest.fn().mockReturnValue({
        toString: jest.fn().mockReturnValue(decodedCode)
      });

      prisma.qrCode.findUnique.mockResolvedValue(mockQRCode);

      const result = await qrCodeService.validateAndDecodeQRCode(qrCodeData);

      expect(result.id).toBe('qr-code-id');
      expect(result.code).toBe(decodedCode);
    });

    it('should throw error for invalid QR code', async () => {
      const qrCodeData = 'invalid-qr-data';
      
      Buffer.from = jest.fn().mockReturnValue({
        toString: jest.fn().mockReturnValue('decoded-code')
      });

      prisma.qrCode.findUnique.mockResolvedValue(null);

      await expect(qrCodeService.validateAndDecodeQRCode(qrCodeData))
        .rejects.toThrow('Invalid QR code');
    });
  });

  describe('generateCustomQRCode', () => {
    const customQRData = {
      merchantId: mockMerchantId,
      data: 'https://example.com/promotion',
      title: 'Special Promotion',
      description: '20% off all items',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      customization: {
        size: 300,
        color: '#FF0000'
      }
    };

    it('should generate custom QR code successfully', async () => {
      const mockGeneratedCode = 'custom-generated-code';
      const mockQRCodeImage = 'data:image/png;base64,custom-image';
      const mockCreatedQRCode = {
        id: 'custom-qr-id',
        code: mockGeneratedCode,
        type: 'CUSTOM',
        data: customQRData.data,
        title: customQRData.title,
        merchantId: mockMerchantId,
        isActive: true
      };

      crypto.randomBytes = jest.fn().mockReturnValue({
        toString: jest.fn().mockReturnValue(mockGeneratedCode)
      });
      QRCode.toDataURL = jest.fn().mockResolvedValue(mockQRCodeImage);
      prisma.qrCode.create.mockResolvedValue(mockCreatedQRCode);

      const result = await qrCodeService.generateCustomQRCode(customQRData);

      expect(result.qrCode.id).toBe('custom-qr-id');
      expect(result.qrCodeImage).toBe(mockQRCodeImage);
      expect(result.qrCode.title).toBe(customQRData.title);
    });
  });

  describe('getQRCodeAnalytics', () => {
    it('should get QR code analytics successfully', async () => {
      const qrCodeId = 'qr-code-id';
      const merchantId = mockMerchantId;

      const mockQRCode = {
        id: qrCodeId,
        type: 'ENROLLMENT',
        scansCount: 50,
        merchantId: merchantId,
        createdAt: new Date()
      };

      const mockAnalytics = {
        totalScans: 50,
        uniqueScans: 35,
        scansByDay: [
          { date: '2024-01-01', scans: 10 },
          { date: '2024-01-02', scans: 15 }
        ],
        conversionRate: 0.7
      };

      prisma.qrCode.findUnique.mockResolvedValue(mockQRCode);
      qrCodeService.calculateAnalytics = jest.fn().mockResolvedValue(mockAnalytics);

      const result = await qrCodeService.getQRCodeAnalytics(qrCodeId, merchantId);

      expect(result.qrCode.id).toBe(qrCodeId);
      expect(result.analytics.totalScans).toBe(50);
      expect(result.analytics.conversionRate).toBe(0.7);
    });

    it('should throw error for non-existent QR code', async () => {
      const qrCodeId = 'non-existent-id';
      const merchantId = mockMerchantId;

      prisma.qrCode.findUnique.mockResolvedValue(null);

      await expect(qrCodeService.getQRCodeAnalytics(qrCodeId, merchantId))
        .rejects.toThrow('QR code not found');
    });

    it('should throw error for unauthorized merchant', async () => {
      const qrCodeId = 'qr-code-id';
      const merchantId = mockMerchantId;

      const mockQRCode = {
        id: qrCodeId,
        merchantId: 'different-merchant-id'
      };

      prisma.qrCode.findUnique.mockResolvedValue(mockQRCode);

      await expect(qrCodeService.getQRCodeAnalytics(qrCodeId, merchantId))
        .rejects.toThrow('Access denied. QR code does not belong to this merchant.');
    });
  });

  describe('deactivateQRCode', () => {
    it('should deactivate QR code successfully', async () => {
      const qrCodeId = 'qr-code-id';
      const merchantId = mockMerchantId;

      const mockQRCode = {
        id: qrCodeId,
        merchantId: merchantId,
        isActive: true
      };

      const mockDeactivatedQRCode = {
        ...mockQRCode,
        isActive: false,
        deactivatedAt: new Date()
      };

      prisma.qrCode.findUnique.mockResolvedValue(mockQRCode);
      prisma.qrCode.update.mockResolvedValue(mockDeactivatedQRCode);

      const result = await qrCodeService.deactivateQRCode(qrCodeId, merchantId);

      expect(result.isActive).toBe(false);
      expect(result.deactivatedAt).toBeDefined();
    });

    it('should throw error for already deactivated QR code', async () => {
      const qrCodeId = 'qr-code-id';
      const merchantId = mockMerchantId;

      const mockQRCode = {
        id: qrCodeId,
        merchantId: merchantId,
        isActive: false
      };

      prisma.qrCode.findUnique.mockResolvedValue(mockQRCode);

      await expect(qrCodeService.deactivateQRCode(qrCodeId, merchantId))
        .rejects.toThrow('QR code is already deactivated');
    });
  });
});