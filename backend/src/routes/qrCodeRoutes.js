const express = require('express');
const { body, param, query } = require('express-validator');
const qrCodeService = require('../services/qrCodeService');
const { authenticateToken, requireRole, requireMerchantCard } = require('../middleware/authMiddleware');
const { validateRequest, asyncHandler } = require('../middleware/errorMiddleware');
const { logger } = require('../utils/logger');
const rateLimit = require('express-rate-limit');

const router = express.Router();

// Rate limiting for QR code operations
const qrGenerateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // Limit each merchant to 50 QR generations per windowMs
  message: {
    error: 'Too many QR code generation requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const qrScanLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // Limit each customer to 30 scans per minute
  message: {
    error: 'Too many QR code scan attempts, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Validation schemas
const generateQRValidation = [
  param('cardId')
    .isUUID()
    .withMessage('Invalid card ID format'),
  body('options.size')
    .optional()
    .isInt({ min: 128, max: 1024 })
    .withMessage('QR code size must be between 128 and 1024 pixels'),
  body('options.darkColor')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Dark color must be a valid hex color'),
  body('options.lightColor')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Light color must be a valid hex color'),
  body('options.expiresAt')
    .optional()
    .isISO8601()
    .withMessage('Expiration date must be a valid ISO 8601 date')
];

const scanQRValidation = [
  body('qrData')
    .notEmpty()
    .withMessage('QR data is required')
    .isLength({ max: 2000 })
    .withMessage('QR data is too long')
];

const customQRValidation = [
  body('data')
    .notEmpty()
    .withMessage('Data is required for QR code generation'),
  body('options.size')
    .optional()
    .isInt({ min: 128, max: 1024 })
    .withMessage('QR code size must be between 128 and 1024 pixels')
];

const staffQRValidation = [
  param('cardId')
    .isUUID()
    .withMessage('Invalid card ID format'),
  body('action')
    .isIn(['ADD_POINTS', 'ADD_STAMPS', 'REDEEM'])
    .withMessage('Invalid action type'),
  body('validityMinutes')
    .optional()
    .isInt({ min: 5, max: 1440 })
    .withMessage('Validity must be between 5 minutes and 24 hours')
];

/**
 * @route   POST /api/qr/generate/:cardId
 * @desc    Generate QR code for loyalty card enrollment
 * @access  Private (Merchant only)
 */
router.post('/generate/:cardId',
  qrGenerateLimit,
  authenticateToken,
  requireRole(['MERCHANT']),
  requireMerchantCard,
  generateQRValidation,
  validateRequest,
  asyncHandler(async (req, res) => {
    const { cardId } = req.params;
    const options = {
      ...req.body.options,
      generatedBy: req.user.id
    };

    const qrResult = await qrCodeService.generateCardQRCode(cardId, options);

    logger.logBusiness('QR code generated via API', {
      cardId,
      merchantId: req.user.id,
      qrCodeId: qrResult.qrCodeId
    });

    res.status(201).json({
      success: true,
      message: 'QR code generated successfully',
      data: {
        qrCodeId: qrResult.qrCodeId,
        enrollmentCode: qrResult.enrollmentCode,
        qrCodeImage: {
          dataURL: qrResult.qrCodeImage.dataURL,
          mimeType: qrResult.qrCodeImage.mimeType
        },
        cardInfo: qrResult.cardInfo,
        expiresAt: qrResult.expiresAt,
        createdAt: qrResult.createdAt
      }
    });
  })
);

/**
 * @route   POST /api/qr/scan
 * @desc    Scan and validate QR code for loyalty card enrollment
 * @access  Private (Customer only)
 */
router.post('/scan',
  qrScanLimit,
  authenticateToken,
  requireRole(['CUSTOMER']),
  scanQRValidation,
  validateRequest,
  asyncHandler(async (req, res) => {
    const { qrData } = req.body;
    const customerId = req.user.id;

    const scanResult = await qrCodeService.validateAndProcessQRScan(qrData, customerId);

    logger.logBusiness('QR code scanned via API', {
      customerId,
      cardId: scanResult.loyaltyCard.id,
      merchantId: scanResult.loyaltyCard.merchant.id
    });

    res.status(200).json({
      success: true,
      message: scanResult.message,
      data: {
        enrollment: scanResult.enrollment,
        loyaltyCard: {
          id: scanResult.loyaltyCard.id,
          title: scanResult.loyaltyCard.title,
          description: scanResult.loyaltyCard.description,
          type: scanResult.loyaltyCard.type,
          pointsRequired: scanResult.loyaltyCard.pointsRequired,
          stampsRequired: scanResult.loyaltyCard.stampsRequired,
          rewardDescription: scanResult.loyaltyCard.rewardDescription,
          merchant: {
            businessName: scanResult.loyaltyCard.merchant.businessName,
            businessType: scanResult.loyaltyCard.merchant.businessType
          }
        }
      }
    });
  })
);

/**
 * @route   POST /api/qr/custom
 * @desc    Generate custom QR code
 * @access  Private (Authenticated users)
 */
router.post('/custom',
  qrGenerateLimit,
  authenticateToken,
  customQRValidation,
  validateRequest,
  asyncHandler(async (req, res) => {
    const { data, options = {} } = req.body;

    const qrResult = await qrCodeService.generateCustomQRCode(data, options);

    logger.logBusiness('Custom QR code generated', {
      userId: req.user.id,
      dataType: typeof data
    });

    res.status(201).json({
      success: true,
      message: 'Custom QR code generated successfully',
      data: {
        qrCodeImage: {
          dataURL: qrResult.qrCodeImage.dataURL,
          mimeType: qrResult.qrCodeImage.mimeType
        }
      }
    });
  })
);

/**
 * @route   POST /api/qr/staff/:cardId
 * @desc    Generate QR code for staff actions (points/stamps)
 * @access  Private (Merchant only)
 */
router.post('/staff/:cardId',
  qrGenerateLimit,
  authenticateToken,
  requireRole(['MERCHANT']),
  requireMerchantCard,
  staffQRValidation,
  validateRequest,
  asyncHandler(async (req, res) => {
    const { cardId } = req.params;
    const { action, validityMinutes = 60, size = 256 } = req.body;

    const options = {
      validityMinutes,
      size
    };

    const qrResult = await qrCodeService.generateStaffQRCode(cardId, action, options);

    logger.logBusiness('Staff QR code generated', {
      cardId,
      action,
      merchantId: req.user.id,
      staffCode: qrResult.staffCode
    });

    res.status(201).json({
      success: true,
      message: 'Staff QR code generated successfully',
      data: {
        staffCode: qrResult.staffCode,
        qrCodeImage: {
          dataURL: qrResult.qrCodeImage.dataURL,
          mimeType: qrResult.qrCodeImage.mimeType
        },
        action: qrResult.action,
        expiresAt: qrResult.expiresAt
      }
    });
  })
);

/**
 * @route   GET /api/qr/analytics/:cardId
 * @desc    Get QR code analytics for a loyalty card
 * @access  Private (Merchant only)
 */
router.get('/analytics/:cardId',
  authenticateToken,
  requireRole(['MERCHANT']),
  requireMerchantCard,
  [
    param('cardId')
      .isUUID()
      .withMessage('Invalid card ID format')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { cardId } = req.params;

    const analytics = await qrCodeService.getQRCodeAnalytics(cardId);

    res.status(200).json({
      success: true,
      message: 'QR code analytics retrieved successfully',
      data: analytics
    });
  })
);

/**
 * @route   PUT /api/qr/deactivate/:qrCodeId
 * @desc    Deactivate a QR code
 * @access  Private (Merchant only)
 */
router.put('/deactivate/:qrCodeId',
  authenticateToken,
  requireRole(['MERCHANT']),
  [
    param('qrCodeId')
      .isUUID()
      .withMessage('Invalid QR code ID format')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { qrCodeId } = req.params;

    const result = await qrCodeService.deactivateQRCode(qrCodeId);

    logger.logBusiness('QR code deactivated via API', {
      qrCodeId,
      merchantId: req.user.id
    });

    res.status(200).json({
      success: true,
      message: result.message
    });
  })
);

/**
 * @route   POST /api/qr/validate
 * @desc    Validate QR code format without processing
 * @access  Private (Authenticated users)
 */
router.post('/validate',
  authenticateToken,
  [
    body('qrData')
      .notEmpty()
      .withMessage('QR data is required')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { qrData } = req.body;

    const isValid = qrCodeService.validateQRCodeFormat(qrData);

    let parsedData = null;
    if (isValid) {
      try {
        parsedData = JSON.parse(qrData);
      } catch (error) {
        // Already handled by validateQRCodeFormat
      }
    }

    res.status(200).json({
      success: true,
      message: 'QR code validation completed',
      data: {
        isValid,
        type: parsedData?.type || null,
        version: parsedData?.version || null
      }
    });
  })
);

/**
 * @route   GET /api/qr/download/:qrCodeId
 * @desc    Download QR code image
 * @access  Private (Merchant only)
 */
router.get('/download/:qrCodeId',
  authenticateToken,
  requireRole(['MERCHANT']),
  [
    param('qrCodeId')
      .isUUID()
      .withMessage('Invalid QR code ID format'),
    query('format')
      .optional()
      .isIn(['png', 'svg'])
      .withMessage('Format must be png or svg')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { qrCodeId } = req.params;
    const format = req.query.format || 'png';

    // This would require additional implementation to store and retrieve QR images
    // For now, return a placeholder response
    res.status(501).json({
      success: false,
      message: 'QR code download feature not yet implemented',
      data: {
        qrCodeId,
        requestedFormat: format
      }
    });
  })
);

/**
 * @route   GET /api/qr/history
 * @desc    Get user's QR code generation/scan history
 * @access  Private (Authenticated users)
 */
router.get('/history',
  authenticateToken,
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
    query('type')
      .optional()
      .isIn(['generated', 'scanned'])
      .withMessage('Type must be either generated or scanned')
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const type = req.query.type;
    const userId = req.user.id;

    // This would require additional implementation to track QR history
    // For now, return a placeholder response
    res.status(501).json({
      success: false,
      message: 'QR code history feature not yet implemented',
      data: {
        userId,
        page,
        limit,
        type
      }
    });
  })
);

module.exports = router;