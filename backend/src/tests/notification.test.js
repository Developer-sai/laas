const request = require('supertest');
const app = require('../server');
const { prisma } = require('../config/database');
const jwt = require('jsonwebtoken');
const NotificationService = require('../services/notificationService');
const EmailService = require('../services/emailService');

// Mock dependencies
jest.mock('../config/database', () => ({
  prisma: {
    notification: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
      count: jest.fn()
    },
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn()
    },
    customer: {
      findUnique: jest.fn()
    },
    merchant: {
      findUnique: jest.fn()
    }
  }
}));

jest.mock('jsonwebtoken');
jest.mock('../services/emailService');

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: {
    logBusiness: jest.fn(),
    logError: jest.fn()
  }
}));

// Mock NotificationService
jest.mock('../services/notificationService');

describe('Notification Routes', () => {
  let customerToken, merchantToken, adminToken;
  const mockUserId = 'user-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockMerchantId = 'merchant-id-123';
  const mockNotificationId = 'notification-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock JWT verification
    jwt.verify = jest.fn();
    
    // Create mock tokens
    customerToken = 'Bearer customer-jwt-token';
    merchantToken = 'Bearer merchant-jwt-token';
    adminToken = 'Bearer admin-jwt-token';
  });

  describe('GET /api/notifications', () => {
    it('should get user notifications successfully', async () => {
      const mockNotifications = [
        {
          id: 'notif-1',
          type: 'REWARD_EARNED',
          title: 'Reward Earned!',
          message: 'You earned a free coffee!',
          isRead: false,
          createdAt: new Date(),
          data: {
            loyaltyCardId: 'card-1',
            rewardType: 'FREE_ITEM'
          }
        },
        {
          id: 'notif-2',
          type: 'POINTS_EARNED',
          title: 'Points Earned',
          message: 'You earned 10 points!',
          isRead: true,
          createdAt: new Date(),
          data: {
            points: 10,
            transactionId: 'trans-1'
          }
        }
      ];

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findMany.mockResolvedValue(mockNotifications);
      prisma.notification.count.mockResolvedValue(2);

      const response = await request(app)
        .get('/api/notifications')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.notifications).toHaveLength(2);
      expect(response.body.data.notifications[0].type).toBe('REWARD_EARNED');
      expect(response.body.data.pagination.total).toBe(2);
    });

    it('should filter notifications by type', async () => {
      const mockRewardNotifications = [
        {
          id: 'notif-1',
          type: 'REWARD_EARNED',
          title: 'Reward Earned!',
          message: 'You earned a free coffee!',
          isRead: false,
          createdAt: new Date()
        }
      ];

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findMany.mockResolvedValue(mockRewardNotifications);
      prisma.notification.count.mockResolvedValue(1);

      const response = await request(app)
        .get('/api/notifications?type=REWARD_EARNED')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.notifications[0].type).toBe('REWARD_EARNED');
    });

    it('should filter unread notifications', async () => {
      const mockUnreadNotifications = [
        {
          id: 'notif-1',
          type: 'REWARD_EARNED',
          title: 'Reward Earned!',
          isRead: false,
          createdAt: new Date()
        }
      ];

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findMany.mockResolvedValue(mockUnreadNotifications);
      prisma.notification.count.mockResolvedValue(1);

      const response = await request(app)
        .get('/api/notifications?unread=true')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.notifications[0].isRead).toBe(false);
    });

    it('should handle pagination correctly', async () => {
      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(50);

      const response = await request(app)
        .get('/api/notifications?page=2&limit=10')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.pagination.page).toBe(2);
      expect(response.body.data.pagination.limit).toBe(10);
      expect(response.body.data.pagination.total).toBe(50);
      expect(response.body.data.pagination.totalPages).toBe(5);
    });
  });

  describe('PUT /api/notifications/:id/read', () => {
    it('should mark notification as read successfully', async () => {
      const mockNotification = {
        id: mockNotificationId,
        userId: mockUserId,
        type: 'REWARD_EARNED',
        title: 'Reward Earned!',
        isRead: false
      };

      const mockUpdatedNotification = {
        ...mockNotification,
        isRead: true,
        readAt: new Date()
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findUnique.mockResolvedValue(mockNotification);
      prisma.notification.update.mockResolvedValue(mockUpdatedNotification);

      const response = await request(app)
        .put(`/api/notifications/${mockNotificationId}/read`)
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Notification marked as read');
      expect(response.body.data.notification.isRead).toBe(true);
    });

    it('should return 404 for non-existent notification', async () => {
      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .put('/api/notifications/non-existent-id/read')
        .set('Authorization', customerToken)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Notification not found');
    });

    it('should return 403 for unauthorized access', async () => {
      const mockNotification = {
        id: mockNotificationId,
        userId: 'different-user-id',
        type: 'REWARD_EARNED',
        isRead: false
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findUnique.mockResolvedValue(mockNotification);

      const response = await request(app)
        .put(`/api/notifications/${mockNotificationId}/read`)
        .set('Authorization', customerToken)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied');
    });
  });

  describe('PUT /api/notifications/mark-all-read', () => {
    it('should mark all notifications as read successfully', async () => {
      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.updateMany.mockResolvedValue({ count: 5 });

      const response = await request(app)
        .put('/api/notifications/mark-all-read')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('All notifications marked as read');
      expect(response.body.data.updatedCount).toBe(5);
    });
  });

  describe('DELETE /api/notifications/:id', () => {
    it('should delete notification successfully', async () => {
      const mockNotification = {
        id: mockNotificationId,
        userId: mockUserId,
        type: 'REWARD_EARNED',
        title: 'Reward Earned!'
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findUnique.mockResolvedValue(mockNotification);
      prisma.notification.delete.mockResolvedValue(mockNotification);

      const response = await request(app)
        .delete(`/api/notifications/${mockNotificationId}`)
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Notification deleted successfully');
    });

    it('should return 404 for non-existent notification', async () => {
      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.notification.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/notifications/non-existent-id')
        .set('Authorization', customerToken)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Notification not found');
    });
  });

  describe('POST /api/notifications/send (Admin/Merchant only)', () => {
    const validNotificationData = {
      type: 'PROMOTION',
      title: 'Special Offer!',
      message: 'Get 20% off your next purchase!',
      targetAudience: 'ALL_CUSTOMERS',
      data: {
        promoCode: 'SAVE20',
        expiryDate: '2024-12-31'
      }
    };

    it('should send notification to all customers successfully (Admin)', async () => {
      jwt.verify.mockReturnValue({
        id: 'admin-user-id',
        role: 'ADMIN'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-user-id',
        role: 'ADMIN'
      });

      NotificationService.prototype.sendBulkNotification = jest.fn().mockResolvedValue({
        sentCount: 150,
        failedCount: 0
      });

      const response = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', adminToken)
        .send(validNotificationData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Notification sent successfully');
      expect(response.body.data.sentCount).toBe(150);
    });

    it('should send notification to merchant customers (Merchant)', async () => {
      const merchantNotificationData = {
        ...validNotificationData,
        targetAudience: 'MERCHANT_CUSTOMERS'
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

      NotificationService.prototype.sendBulkNotification = jest.fn().mockResolvedValue({
        sentCount: 25,
        failedCount: 2
      });

      const response = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', merchantToken)
        .send(merchantNotificationData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.sentCount).toBe(25);
      expect(response.body.data.failedCount).toBe(2);
    });

    it('should return 400 for invalid notification data', async () => {
      const invalidNotificationData = {
        type: 'INVALID_TYPE',
        title: '', // Empty title
        message: 'Test message'
      };

      jwt.verify.mockReturnValue({
        id: 'admin-user-id',
        role: 'ADMIN'
      });

      const response = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', adminToken)
        .send(invalidNotificationData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    it('should return 403 for customer role', async () => {
      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      const response = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', customerToken)
        .send(validNotificationData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access denied. Insufficient permissions.');
    });
  });

  describe('GET /api/notifications/stats', () => {
    it('should get notification statistics successfully', async () => {
      const mockStats = {
        total: 100,
        unread: 15,
        byType: {
          REWARD_EARNED: 25,
          POINTS_EARNED: 30,
          PROMOTION: 20,
          SYSTEM: 15,
          TRANSACTION: 10
        },
        recentActivity: {
          today: 5,
          thisWeek: 12,
          thisMonth: 35
        }
      };

      jwt.verify.mockReturnValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId,
        role: 'CUSTOMER'
      });

      NotificationService.prototype.getNotificationStats = jest.fn().mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/notifications/stats')
        .set('Authorization', customerToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.stats.total).toBe(100);
      expect(response.body.data.stats.unread).toBe(15);
      expect(response.body.data.stats.byType.REWARD_EARNED).toBe(25);
    });
  });
});

// NotificationService Unit Tests
describe('NotificationService', () => {
  let notificationService;
  const mockUserId = 'user-id-123';
  const mockCustomerId = 'customer-id-123';
  const mockMerchantId = 'merchant-id-123';

  beforeEach(() => {
    jest.clearAllMocks();
    notificationService = new NotificationService();
  });

  describe('createNotification', () => {
    it('should create notification successfully', async () => {
      const notificationData = {
        userId: mockUserId,
        type: 'REWARD_EARNED',
        title: 'Reward Earned!',
        message: 'You earned a free coffee!',
        data: {
          loyaltyCardId: 'card-1',
          rewardType: 'FREE_ITEM'
        }
      };

      const mockCreatedNotification = {
        id: 'notification-id-123',
        ...notificationData,
        isRead: false,
        createdAt: new Date()
      };

      prisma.notification.create.mockResolvedValue(mockCreatedNotification);

      const result = await notificationService.createNotification(notificationData);

      expect(result.id).toBe('notification-id-123');
      expect(result.type).toBe('REWARD_EARNED');
      expect(result.isRead).toBe(false);
      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: mockUserId,
            type: 'REWARD_EARNED',
            title: 'Reward Earned!',
            message: 'You earned a free coffee!'
          })
        })
      );
    });

    it('should handle notification creation with email sending', async () => {
      const notificationData = {
        userId: mockUserId,
        type: 'REWARD_EARNED',
        title: 'Reward Earned!',
        message: 'You earned a free coffee!',
        sendEmail: true
      };

      const mockUser = {
        id: mockUserId,
        email: 'user@example.com',
        firstName: 'John',
        customer: {
          preferences: {
            emailNotifications: true
          }
        }
      };

      const mockCreatedNotification = {
        id: 'notification-id-123',
        ...notificationData,
        isRead: false,
        createdAt: new Date()
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.notification.create.mockResolvedValue(mockCreatedNotification);
      EmailService.prototype.sendNotificationEmail = jest.fn().mockResolvedValue(true);

      const result = await notificationService.createNotification(notificationData);

      expect(result.id).toBe('notification-id-123');
      expect(EmailService.prototype.sendNotificationEmail).toHaveBeenCalledWith(
        mockUser.email,
        notificationData.title,
        notificationData.message,
        expect.any(Object)
      );
    });
  });

  describe('sendBulkNotification', () => {
    it('should send notification to all customers', async () => {
      const notificationData = {
        type: 'PROMOTION',
        title: 'Special Offer!',
        message: 'Get 20% off your next purchase!',
        targetAudience: 'ALL_CUSTOMERS'
      };

      const mockCustomers = [
        {
          id: 'user-1',
          email: 'customer1@example.com',
          customer: {
            preferences: { emailNotifications: true }
          }
        },
        {
          id: 'user-2',
          email: 'customer2@example.com',
          customer: {
            preferences: { emailNotifications: false }
          }
        }
      ];

      prisma.user.findMany.mockResolvedValue(mockCustomers);
      prisma.notification.create.mockResolvedValue({ id: 'notif-1' });
      EmailService.prototype.sendNotificationEmail = jest.fn().mockResolvedValue(true);

      const result = await notificationService.sendBulkNotification(notificationData);

      expect(result.sentCount).toBe(2);
      expect(result.failedCount).toBe(0);
      expect(prisma.notification.create).toHaveBeenCalledTimes(2);
      expect(EmailService.prototype.sendNotificationEmail).toHaveBeenCalledTimes(1); // Only for user with email notifications enabled
    });

    it('should send notification to merchant customers', async () => {
      const notificationData = {
        type: 'PROMOTION',
        title: 'Special Offer!',
        message: 'Get 20% off your next purchase!',
        targetAudience: 'MERCHANT_CUSTOMERS',
        merchantId: mockMerchantId
      };

      const mockMerchantCustomers = [
        {
          id: 'user-1',
          email: 'customer1@example.com',
          customer: {
            preferences: { emailNotifications: true }
          }
        }
      ];

      // Mock the complex query for merchant customers
      prisma.user.findMany.mockResolvedValue(mockMerchantCustomers);
      prisma.notification.create.mockResolvedValue({ id: 'notif-1' });
      EmailService.prototype.sendNotificationEmail = jest.fn().mockResolvedValue(true);

      const result = await notificationService.sendBulkNotification(notificationData);

      expect(result.sentCount).toBe(1);
      expect(result.failedCount).toBe(0);
    });

    it('should handle failures gracefully', async () => {
      const notificationData = {
        type: 'PROMOTION',
        title: 'Special Offer!',
        message: 'Get 20% off your next purchase!',
        targetAudience: 'ALL_CUSTOMERS'
      };

      const mockCustomers = [
        { id: 'user-1', email: 'customer1@example.com' },
        { id: 'user-2', email: 'customer2@example.com' }
      ];

      prisma.user.findMany.mockResolvedValue(mockCustomers);
      prisma.notification.create
        .mockResolvedValueOnce({ id: 'notif-1' })
        .mockRejectedValueOnce(new Error('Database error'));

      const result = await notificationService.sendBulkNotification(notificationData);

      expect(result.sentCount).toBe(1);
      expect(result.failedCount).toBe(1);
    });
  });

  describe('getNotificationStats', () => {
    it('should calculate notification statistics correctly', async () => {
      const mockNotifications = [
        {
          type: 'REWARD_EARNED',
          isRead: false,
          createdAt: new Date()
        },
        {
          type: 'REWARD_EARNED',
          isRead: true,
          createdAt: new Date()
        },
        {
          type: 'POINTS_EARNED',
          isRead: false,
          createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000) // Yesterday
        },
        {
          type: 'PROMOTION',
          isRead: true,
          createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) // Last week
        }
      ];

      prisma.notification.findMany.mockResolvedValue(mockNotifications);
      prisma.notification.count.mockResolvedValue(4);

      const result = await notificationService.getNotificationStats(mockUserId);

      expect(result.total).toBe(4);
      expect(result.unread).toBe(2);
      expect(result.byType.REWARD_EARNED).toBe(2);
      expect(result.byType.POINTS_EARNED).toBe(1);
      expect(result.byType.PROMOTION).toBe(1);
      expect(result.recentActivity.today).toBe(2);
      expect(result.recentActivity.thisWeek).toBe(3);
    });
  });

  describe('markAsRead', () => {
    it('should mark notification as read successfully', async () => {
      const mockNotification = {
        id: 'notification-id-123',
        userId: mockUserId,
        isRead: false
      };

      const mockUpdatedNotification = {
        ...mockNotification,
        isRead: true,
        readAt: new Date()
      };

      prisma.notification.findUnique.mockResolvedValue(mockNotification);
      prisma.notification.update.mockResolvedValue(mockUpdatedNotification);

      const result = await notificationService.markAsRead('notification-id-123', mockUserId);

      expect(result.isRead).toBe(true);
      expect(result.readAt).toBeDefined();
      expect(prisma.notification.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'notification-id-123' },
          data: expect.objectContaining({
            isRead: true,
            readAt: expect.any(Date)
          })
        })
      );
    });

    it('should throw error for unauthorized access', async () => {
      const mockNotification = {
        id: 'notification-id-123',
        userId: 'different-user-id',
        isRead: false
      };

      prisma.notification.findUnique.mockResolvedValue(mockNotification);

      await expect(
        notificationService.markAsRead('notification-id-123', mockUserId)
      ).rejects.toThrow('Access denied');
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all user notifications as read', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 5 });

      const result = await notificationService.markAllAsRead(mockUserId);

      expect(result.count).toBe(5);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: mockUserId,
            isRead: false
          },
          data: expect.objectContaining({
            isRead: true,
            readAt: expect.any(Date)
          })
        })
      );
    });
  });

  describe('deleteNotification', () => {
    it('should delete notification successfully', async () => {
      const mockNotification = {
        id: 'notification-id-123',
        userId: mockUserId,
        type: 'REWARD_EARNED'
      };

      prisma.notification.findUnique.mockResolvedValue(mockNotification);
      prisma.notification.delete.mockResolvedValue(mockNotification);

      const result = await notificationService.deleteNotification('notification-id-123', mockUserId);

      expect(result.id).toBe('notification-id-123');
      expect(prisma.notification.delete).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'notification-id-123' }
        })
      );
    });

    it('should throw error for unauthorized deletion', async () => {
      const mockNotification = {
        id: 'notification-id-123',
        userId: 'different-user-id',
        type: 'REWARD_EARNED'
      };

      prisma.notification.findUnique.mockResolvedValue(mockNotification);

      await expect(
        notificationService.deleteNotification('notification-id-123', mockUserId)
      ).rejects.toThrow('Access denied');
    });
  });

  describe('validateNotificationData', () => {
    it('should validate notification data successfully', () => {
      const validData = {
        type: 'REWARD_EARNED',
        title: 'Reward Earned!',
        message: 'You earned a free coffee!',
        targetAudience: 'ALL_CUSTOMERS'
      };

      const result = notificationService.validateNotificationData(validData);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should return validation errors for invalid data', () => {
      const invalidData = {
        type: 'INVALID_TYPE',
        title: '', // Empty title
        message: 'Test message',
        targetAudience: 'INVALID_AUDIENCE'
      };

      const result = notificationService.validateNotificationData(invalidData);
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('getNotificationTemplate', () => {
    it('should return correct template for reward earned', () => {
      const data = {
        rewardType: 'FREE_ITEM',
        itemName: 'Coffee'
      };

      const template = notificationService.getNotificationTemplate('REWARD_EARNED', data);
      
      expect(template.title).toContain('Reward');
      expect(template.message).toContain('Coffee');
    });

    it('should return correct template for points earned', () => {
      const data = {
        points: 10,
        merchantName: 'Coffee Shop'
      };

      const template = notificationService.getNotificationTemplate('POINTS_EARNED', data);
      
      expect(template.title).toContain('Points');
      expect(template.message).toContain('10');
      expect(template.message).toContain('Coffee Shop');
    });

    it('should return default template for unknown type', () => {
      const template = notificationService.getNotificationTemplate('UNKNOWN_TYPE', {});
      
      expect(template.title).toBe('Notification');
      expect(template.message).toBe('You have a new notification.');
    });
  });
});