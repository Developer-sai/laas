const QRCode = require('qrcode');
const crypto = require('crypto');
const { prisma } = require('../config/database');
const { logger } = require('../utils/logger');
const { AppError } = require('../middleware/errorMiddleware');

class QRCodeService {
  /**
   * Generate QR code for loyalty card enrollment
   * @param {string} cardId - Loyalty card ID
   * @param {Object} options - QR code generation options
   * @returns {Promise<Object>} QR code data and image
   */
  async generateCardQRCode(cardId, options = {}) {
    try {
      // Verify card exists and is active
      const card = await prisma.loyaltyCard.findUnique({
        where: { id: cardId },
        include: {
          merchant: {
            select: {
              id: true,
              businessName: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true
                }
              }
            }
          }
        }
      });

      if (!card) {
        throw new AppError('Loyalty card not found', 404);
      }

      if (card.status !== 'ACTIVE') {
        throw new AppError('Cannot generate QR code for inactive card', 400);
      }

      // Generate unique enrollment code
      const enrollmentCode = this.generateEnrollmentCode(cardId);
      
      // Create QR data object
      const qrData = {
        type: 'LOYALTY_CARD_ENROLLMENT',
        cardId: cardId,
        enrollmentCode: enrollmentCode,
        merchantId: card.merchantId,
        cardTitle: card.title,
        businessName: card.merchant.businessName,
        timestamp: new Date().toISOString(),
        version: '1.0'
      };

      // Convert to JSON string
      const qrString = JSON.stringify(qrData);

      // Generate QR code image
      const qrCodeOptions = {
        type: 'png',
        quality: 0.92,
        margin: 1,
        color: {
          dark: options.darkColor || '#000000',
          light: options.lightColor || '#FFFFFF'
        },
        width: options.size || 256,
        errorCorrectionLevel: 'M'
      };

      const qrCodeBuffer = await QRCode.toBuffer(qrString, qrCodeOptions);
      const qrCodeDataURL = await QRCode.toDataURL(qrString, qrCodeOptions);

      // Store QR code record for tracking
      const qrRecord = await prisma.qRCode.create({
        data: {
          loyaltyCardId: cardId,
          enrollmentCode: enrollmentCode,
          qrData: qrString,
          isActive: true,
          expiresAt: options.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
          generatedBy: options.generatedBy || card.merchantId
        }
      });

      logger.logBusiness('QR code generated', {
        cardId,
        qrCodeId: qrRecord.id,
        merchantId: card.merchantId,
        enrollmentCode
      });

      return {
        qrCodeId: qrRecord.id,
        enrollmentCode,
        qrData: qrString,
        qrCodeImage: {
          buffer: qrCodeBuffer,
          dataURL: qrCodeDataURL,
          mimeType: 'image/png'
        },
        cardInfo: {
          id: card.id,
          title: card.title,
          type: card.type,
          businessName: card.merchant.businessName
        },
        expiresAt: qrRecord.expiresAt,
        createdAt: qrRecord.createdAt
      };

    } catch (error) {
      logger.logError('QR code generation failed', error, {
        cardId,
        options
      });
      throw error;
    }
  }

  /**
   * Validate and process QR code scan
   * @param {string} qrData - Scanned QR code data
   * @param {string} customerId - Customer ID attempting to join
   * @returns {Promise<Object>} Validation result and card info
   */
  async validateAndProcessQRScan(qrData, customerId) {
    try {
      // Parse QR data
      let parsedData;
      try {
        parsedData = JSON.parse(qrData);
      } catch (parseError) {
        throw new AppError('Invalid QR code format', 400);
      }

      // Validate QR data structure
      if (!parsedData.type || parsedData.type !== 'LOYALTY_CARD_ENROLLMENT') {
        throw new AppError('Invalid QR code type', 400);
      }

      if (!parsedData.cardId || !parsedData.enrollmentCode) {
        throw new AppError('Invalid QR code data', 400);
      }

      // Find QR code record
      const qrRecord = await prisma.qRCode.findFirst({
        where: {
          loyaltyCardId: parsedData.cardId,
          enrollmentCode: parsedData.enrollmentCode,
          isActive: true
        },
        include: {
          loyaltyCard: {
            include: {
              merchant: {
                select: {
                  id: true,
                  businessName: true,
                  businessType: true,
                  user: {
                    select: {
                      firstName: true,
                      lastName: true
                    }
                  }
                }
              }
            }
          }
        }
      });

      if (!qrRecord) {
        throw new AppError('QR code not found or expired', 404);
      }

      // Check if QR code is expired
      if (qrRecord.expiresAt && new Date() > qrRecord.expiresAt) {
        throw new AppError('QR code has expired', 400);
      }

      // Check if loyalty card is still active
      if (qrRecord.loyaltyCard.status !== 'ACTIVE') {
        throw new AppError('Loyalty card is no longer active', 400);
      }

      // Check if customer is already enrolled
      const existingEnrollment = await prisma.customerLoyaltyCard.findUnique({
        where: {
          customerId_loyaltyCardId: {
            customerId: customerId,
            loyaltyCardId: parsedData.cardId
          }
        }
      });

      if (existingEnrollment) {
        throw new AppError('You are already enrolled in this loyalty program', 409);
      }

      // Enroll customer in loyalty card
      const enrollment = await prisma.customerLoyaltyCard.create({
        data: {
          customerId: customerId,
          loyaltyCardId: parsedData.cardId,
          currentPoints: 0,
          currentStamps: 0,
          currentSpent: 0,
          joinedAt: new Date(),
          status: 'ACTIVE'
        }
      });

      // Update QR code scan count
      await prisma.qRCode.update({
        where: { id: qrRecord.id },
        data: {
          scanCount: {
            increment: 1
          },
          lastScannedAt: new Date()
        }
      });

      // Log successful enrollment
      logger.logBusiness('Customer enrolled via QR scan', {
        customerId,
        cardId: parsedData.cardId,
        qrCodeId: qrRecord.id,
        merchantId: qrRecord.loyaltyCard.merchantId
      });

      return {
        success: true,
        enrollment: {
          id: enrollment.id,
          joinedAt: enrollment.joinedAt,
          status: enrollment.status
        },
        loyaltyCard: {
          id: qrRecord.loyaltyCard.id,
          title: qrRecord.loyaltyCard.title,
          description: qrRecord.loyaltyCard.description,
          type: qrRecord.loyaltyCard.type,
          pointsRequired: qrRecord.loyaltyCard.pointsRequired,
          stampsRequired: qrRecord.loyaltyCard.stampsRequired,
          rewardDescription: qrRecord.loyaltyCard.rewardDescription,
          merchant: qrRecord.loyaltyCard.merchant
        },
        message: `Successfully joined ${qrRecord.loyaltyCard.title}!`
      };

    } catch (error) {
      logger.logError('QR code validation failed', error, {
        qrData: qrData.substring(0, 100) + '...', // Log partial data for debugging
        customerId
      });
      throw error;
    }
  }

  /**
   * Generate custom QR code for various purposes
   * @param {Object} data - Data to encode in QR code
   * @param {Object} options - QR code generation options
   * @returns {Promise<Object>} QR code image data
   */
  async generateCustomQRCode(data, options = {}) {
    try {
      const qrString = typeof data === 'string' ? data : JSON.stringify(data);

      const qrCodeOptions = {
        type: 'png',
        quality: 0.92,
        margin: options.margin || 1,
        color: {
          dark: options.darkColor || '#000000',
          light: options.lightColor || '#FFFFFF'
        },
        width: options.size || 256,
        errorCorrectionLevel: options.errorCorrectionLevel || 'M'
      };

      const qrCodeBuffer = await QRCode.toBuffer(qrString, qrCodeOptions);
      const qrCodeDataURL = await QRCode.toDataURL(qrString, qrCodeOptions);

      return {
        qrData: qrString,
        qrCodeImage: {
          buffer: qrCodeBuffer,
          dataURL: qrCodeDataURL,
          mimeType: 'image/png'
        }
      };

    } catch (error) {
      logger.logError('Custom QR code generation failed', error, { data, options });
      throw new AppError('Failed to generate QR code', 500);
    }
  }

  /**
   * Get QR code analytics
   * @param {string} cardId - Loyalty card ID
   * @returns {Promise<Object>} QR code analytics data
   */
  async getQRCodeAnalytics(cardId) {
    try {
      const analytics = await prisma.qRCode.aggregate({
        where: {
          loyaltyCardId: cardId
        },
        _sum: {
          scanCount: true
        },
        _count: {
          id: true
        }
      });

      const recentScans = await prisma.qRCode.findMany({
        where: {
          loyaltyCardId: cardId,
          lastScannedAt: {
            not: null
          }
        },
        orderBy: {
          lastScannedAt: 'desc'
        },
        take: 10,
        select: {
          id: true,
          scanCount: true,
          lastScannedAt: true,
          createdAt: true
        }
      });

      return {
        totalQRCodes: analytics._count.id || 0,
        totalScans: analytics._sum.scanCount || 0,
        recentScans
      };

    } catch (error) {
      logger.logError('QR code analytics retrieval failed', error, { cardId });
      throw new AppError('Failed to retrieve QR code analytics', 500);
    }
  }

  /**
   * Deactivate QR code
   * @param {string} qrCodeId - QR code ID
   * @returns {Promise<Object>} Deactivation result
   */
  async deactivateQRCode(qrCodeId) {
    try {
      const qrCode = await prisma.qRCode.update({
        where: { id: qrCodeId },
        data: {
          isActive: false,
          deactivatedAt: new Date()
        }
      });

      logger.logBusiness('QR code deactivated', {
        qrCodeId,
        cardId: qrCode.loyaltyCardId
      });

      return {
        success: true,
        message: 'QR code deactivated successfully'
      };

    } catch (error) {
      logger.logError('QR code deactivation failed', error, { qrCodeId });
      throw new AppError('Failed to deactivate QR code', 500);
    }
  }

  /**
   * Generate enrollment code
   * @param {string} cardId - Loyalty card ID
   * @returns {string} Unique enrollment code
   */
  generateEnrollmentCode(cardId) {
    const timestamp = Date.now().toString(36);
    const randomBytes = crypto.randomBytes(4).toString('hex');
    const cardHash = crypto.createHash('md5').update(cardId).digest('hex').substring(0, 4);
    
    return `${timestamp}-${cardHash}-${randomBytes}`.toUpperCase();
  }

  /**
   * Validate QR code format
   * @param {string} qrData - QR code data to validate
   * @returns {boolean} Validation result
   */
  validateQRCodeFormat(qrData) {
    try {
      const parsed = JSON.parse(qrData);
      return (
        parsed.type &&
        parsed.cardId &&
        parsed.enrollmentCode &&
        parsed.timestamp &&
        parsed.version
      );
    } catch {
      return false;
    }
  }

  /**
   * Generate QR code for staff scanning (points/stamps addition)
   * @param {string} cardId - Loyalty card ID
   * @param {string} action - Action type (ADD_POINTS, ADD_STAMPS, REDEEM)
   * @param {Object} options - Generation options
   * @returns {Promise<Object>} Staff QR code data
   */
  async generateStaffQRCode(cardId, action, options = {}) {
    try {
      const card = await prisma.loyaltyCard.findUnique({
        where: { id: cardId },
        include: {
          merchant: {
            select: {
              id: true,
              businessName: true
            }
          }
        }
      });

      if (!card) {
        throw new AppError('Loyalty card not found', 404);
      }

      const staffCode = this.generateEnrollmentCode(cardId + action);
      
      const qrData = {
        type: 'STAFF_ACTION',
        cardId: cardId,
        action: action,
        staffCode: staffCode,
        merchantId: card.merchantId,
        timestamp: new Date().toISOString(),
        expiresAt: new Date(Date.now() + (options.validityMinutes || 60) * 60 * 1000).toISOString(),
        version: '1.0'
      };

      const qrString = JSON.stringify(qrData);
      const qrCodeDataURL = await QRCode.toDataURL(qrString, {
        width: options.size || 256,
        margin: 1,
        errorCorrectionLevel: 'M'
      });

      return {
        staffCode,
        qrData: qrString,
        qrCodeImage: {
          dataURL: qrCodeDataURL,
          mimeType: 'image/png'
        },
        action,
        expiresAt: qrData.expiresAt
      };

    } catch (error) {
      logger.logError('Staff QR code generation failed', error, {
        cardId,
        action,
        options
      });
      throw error;
    }
  }
}

module.exports = new QRCodeService();