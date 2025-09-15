const express = require('express');
const Joi = require('joi');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const { getPrismaClient } = require('../config/database');
const { 
  asyncHandler, 
  ValidationError, 
  NotFoundError,
  ForbiddenError,
  ConflictError
} = require('../middleware/errorMiddleware');
const { 
  authenticate, 
  requireRole, 
  requireMerchantVerified,
  authorizeCardOwnership
} = require('../middleware/authMiddleware');
const logger = require('../utils/logger');

const router = express.Router();
const prisma = getPrismaClient();

// Validation schemas
const createLoyaltyCardSchema = Joi.object({
  name: Joi.string().min(2).max(100).required().messages({
    'string.min': 'Card name must be at least 2 characters long',
    'string.max': 'Card name cannot exceed 100 characters',
    'any.required': 'Card name is required'
  }),
  description: Joi.string().max(500).optional().allow(''),
  type: Joi.string().valid('STAMPS', 'CASHBACK', 'DISCOUNT', 'MEMBERSHIP', 'GIFT_CARD', 'MULTIPASS').required(),
  isActive: Joi.boolean().default(true),
  maxStamps: Joi.when('type', {
    is: 'STAMPS',
    then: Joi.number().integer().min(1).max(30).required().messages({
      'number.min': 'Maximum stamps must be at least 1',
      'number.max': 'Maximum stamps cannot exceed 30',
      'any.required': 'Maximum stamps is required for stamp cards'
    }),
    otherwise: Joi.optional()
  }),
  cashbackPercentage: Joi.when('type', {
    is: 'CASHBACK',
    then: Joi.number().min(0.1).max(50).required().messages({
      'number.min': 'Cashback percentage must be at least 0.1%',
      'number.max': 'Cashback percentage cannot exceed 50%',
      'any.required': 'Cashback percentage is required for cashback cards'
    }),
    otherwise: Joi.optional()
  }),
  discountPercentage: Joi.when('type', {
    is: 'DISCOUNT',
    then: Joi.number().min(1).max(100).required().messages({
      'number.min': 'Discount percentage must be at least 1%',
      'number.max': 'Discount percentage cannot exceed 100%',
      'any.required': 'Discount percentage is required for discount cards'
    }),
    otherwise: Joi.optional()
  }),
  membershipFee: Joi.when('type', {
    is: 'MEMBERSHIP',
    then: Joi.number().min(0).required().messages({
      'number.min': 'Membership fee cannot be negative',
      'any.required': 'Membership fee is required for membership cards'
    }),
    otherwise: Joi.optional()
  }),
  giftCardValue: Joi.when('type', {
    is: 'GIFT_CARD',
    then: Joi.number().min(1).required().messages({
      'number.min': 'Gift card value must be at least 1',
      'any.required': 'Gift card value is required for gift cards'
    }),
    otherwise: Joi.optional()
  }),
  validityPeriod: Joi.number().integer().min(1).max(3650).optional().messages({
    'number.min': 'Validity period must be at least 1 day',
    'number.max': 'Validity period cannot exceed 3650 days (10 years)'
  }),
  termsAndConditions: Joi.string().max(2000).optional().allow(''),
  backgroundColor: Joi.string().pattern(new RegExp('^#[0-9A-Fa-f]{6}$')).default('#007bff'),
  textColor: Joi.string().pattern(new RegExp('^#[0-9A-Fa-f]{6}$')).default('#ffffff'),
  logo: Joi.string().uri().optional().allow(''),
  rewardDescription: Joi.string().max(200).optional().allow(''),
  minimumPurchase: Joi.number().min(0).optional(),
  pointsPerDollar: Joi.number().min(0).optional().default(1)
});

const updateLoyaltyCardSchema = Joi.object({
  name: Joi.string().min(2).max(100).optional(),
  description: Joi.string().max(500).optional().allow(''),
  isActive: Joi.boolean().optional(),
  maxStamps: Joi.number().integer().min(1).max(30).optional(),
  cashbackPercentage: Joi.number().min(0.1).max(50).optional(),
  discountPercentage: Joi.number().min(1).max(100).optional(),
  membershipFee: Joi.number().min(0).optional(),
  giftCardValue: Joi.number().min(1).optional(),
  validityPeriod: Joi.number().integer().min(1).max(3650).optional(),
  termsAndConditions: Joi.string().max(2000).optional().allow(''),
  backgroundColor: Joi.string().pattern(new RegExp('^#[0-9A-Fa-f]{6}$')).optional(),
  textColor: Joi.string().pattern(new RegExp('^#[0-9A-Fa-f]{6}$')).optional(),
  logo: Joi.string().uri().optional().allow(''),
  rewardDescription: Joi.string().max(200).optional().allow(''),
  minimumPurchase: Joi.number().min(0).optional(),
  pointsPerDollar: Joi.number().min(0).optional()
});

const enrollCustomerSchema = Joi.object({
  customerId: Joi.string().uuid().optional(), // Optional if enrolling via QR scan
  customerEmail: Joi.string().email().optional() // Alternative to customerId
}).or('customerId', 'customerEmail');

const searchCardsSchema = Joi.object({
  query: Joi.string().min(1).max(100).optional(),
  type: Joi.string().valid('STAMPS', 'CASHBACK', 'DISCOUNT', 'MEMBERSHIP', 'GIFT_CARD', 'MULTIPASS').optional(),
  isActive: Joi.boolean().optional(),
  merchantId: Joi.string().uuid().optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sortBy: Joi.string().valid('createdAt', 'name', 'type', 'customersCount').default('createdAt'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

// Helper functions
const generateQRCode = async (data) => {
  try {
    const qrCodeDataURL = await QRCode.toDataURL(JSON.stringify(data), {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });
    return qrCodeDataURL;
  } catch (error) {
    logger.logError('qr_code_generation_failed', error, { data });
    throw new Error('Failed to generate QR code');
  }
};

const calculateExpiryDate = (validityPeriod) => {
  if (!validityPeriod) return null;
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + validityPeriod);
  return expiryDate;
};

// Routes

/**
 * @route   POST /api/v1/loyalty-cards
 * @desc    Create a new loyalty card
 * @access  Private (Merchants only)
 */
router.post('/', authenticate, requireRole(['MERCHANT']), requireMerchantVerified, asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = createLoyaltyCardSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  // Check if merchant already has a card with the same name
  const existingCard = await prisma.loyaltyCard.findFirst({
    where: {
      merchantId: req.user.id,
      name: value.name
    }
  });
  
  if (existingCard) {
    throw new ConflictError('You already have a loyalty card with this name');
  }
  
  // Generate unique card code
  let cardCode;
  let isUnique = false;
  while (!isUnique) {
    cardCode = `LC${Date.now()}${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const existing = await prisma.loyaltyCard.findUnique({
      where: { cardCode }
    });
    if (!existing) isUnique = true;
  }
  
  // Calculate expiry date
  const expiryDate = calculateExpiryDate(value.validityPeriod);
  
  // Create loyalty card
  const loyaltyCard = await prisma.loyaltyCard.create({
    data: {
      ...value,
      merchantId: req.user.id,
      cardCode,
      expiryDate
    },
    include: {
      merchant: {
        select: {
          businessName: true,
          logo: true
        }
      }
    }
  });
  
  // Generate QR code for the card
  const qrData = {
    type: 'loyalty_card',
    cardId: loyaltyCard.id,
    cardCode: loyaltyCard.cardCode,
    merchantId: req.user.id,
    enrollUrl: `${process.env.FRONTEND_URL}/enroll/${loyaltyCard.cardCode}`
  };
  
  const qrCodeDataURL = await generateQRCode(qrData);
  
  // Update card with QR code
  const updatedCard = await prisma.loyaltyCard.update({
    where: { id: loyaltyCard.id },
    data: { qrCode: qrCodeDataURL },
    include: {
      merchant: {
        select: {
          businessName: true,
          logo: true
        }
      },
      _count: {
        select: {
          customers: true,
          transactions: true
        }
      }
    }
  });
  
  logger.logBusiness('loyalty_card_created', req.user.id, {
    cardId: loyaltyCard.id,
    cardType: value.type,
    cardName: value.name
  });
  
  res.status(201).json({
    status: 'success',
    message: 'Loyalty card created successfully',
    data: { loyaltyCard: updatedCard }
  });
}));

/**
 * @route   GET /api/v1/loyalty-cards
 * @desc    Get loyalty cards (filtered by user role)
 * @access  Private
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
  // Validate query parameters
  const { error, value } = searchCardsSchema.validate(req.query);
  if (error) {
    throw new ValidationError('Invalid query parameters', error.details.map(d => d.message));
  }
  
  const { query, type, isActive, merchantId, page, limit, sortBy, sortOrder } = value;
  
  let where = {};
  let include = {
    merchant: {
      select: {
        businessName: true,
        logo: true
      }
    },
    _count: {
      select: {
        customers: true,
        transactions: true
      }
    }
  };
  
  // Filter based on user role
  if (req.user.role === 'MERCHANT') {
    where.merchantId = req.user.id;
  } else if (req.user.role === 'CUSTOMER') {
    // For customers, show cards they're enrolled in or public active cards
    include.customers = {
      where: { customerId: req.user.id },
      select: {
        id: true,
        currentStamps: true,
        currentPoints: true,
        isActive: true,
        joinedAt: true
      }
    };
  }
  
  // Apply filters
  if (query) {
    where.OR = [
      { name: { contains: query, mode: 'insensitive' } },
      { description: { contains: query, mode: 'insensitive' } }
    ];
  }
  
  if (type) where.type = type;
  if (isActive !== undefined) where.isActive = isActive;
  if (merchantId && req.user.role === 'ADMIN') where.merchantId = merchantId;
  
  // Build orderBy clause
  let orderBy = {};
  if (sortBy === 'customersCount') {
    orderBy = { customers: { _count: sortOrder } };
  } else {
    orderBy = { [sortBy]: sortOrder };
  }
  
  const loyaltyCards = await prisma.loyaltyCard.findMany({
    where,
    include,
    orderBy,
    skip: (page - 1) * limit,
    take: limit
  });
  
  const total = await prisma.loyaltyCard.count({ where });
  
  res.json({
    status: 'success',
    data: {
      loyaltyCards,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
}));

/**
 * @route   GET /api/v1/loyalty-cards/:id
 * @desc    Get loyalty card by ID
 * @access  Private
 */
router.get('/:id', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  let include = {
    merchant: {
      select: {
        id: true,
        businessName: true,
        businessType: true,
        logo: true,
        address: true,
        city: true,
        phone: true
      }
    },
    _count: {
      select: {
        customers: true,
        transactions: true
      }
    }
  };
  
  // Add customer-specific data if user is a customer
  if (req.user.role === 'CUSTOMER') {
    include.customers = {
      where: { customerId: req.user.id },
      select: {
        id: true,
        currentStamps: true,
        currentPoints: true,
        totalSpent: true,
        isActive: true,
        joinedAt: true,
        lastTransactionAt: true
      }
    };
  }
  
  const loyaltyCard = await prisma.loyaltyCard.findUnique({
    where: { id },
    include
  });
  
  if (!loyaltyCard) {
    throw new NotFoundError('Loyalty card not found');
  }
  
  // Check access permissions
  if (req.user.role === 'MERCHANT' && loyaltyCard.merchantId !== req.user.id) {
    throw new ForbiddenError('Access denied');
  }
  
  res.json({
    status: 'success',
    data: { loyaltyCard }
  });
}));

/**
 * @route   GET /api/v1/loyalty-cards/code/:cardCode
 * @desc    Get loyalty card by card code (for QR scanning)
 * @access  Public
 */
router.get('/code/:cardCode', asyncHandler(async (req, res) => {
  const { cardCode } = req.params;
  
  const loyaltyCard = await prisma.loyaltyCard.findUnique({
    where: { cardCode },
    include: {
      merchant: {
        select: {
          id: true,
          businessName: true,
          businessType: true,
          logo: true,
          address: true,
          city: true
        }
      }
    }
  });
  
  if (!loyaltyCard) {
    throw new NotFoundError('Loyalty card not found');
  }
  
  if (!loyaltyCard.isActive) {
    throw new ValidationError('This loyalty card is no longer active');
  }
  
  // Check if card has expired
  if (loyaltyCard.expiryDate && loyaltyCard.expiryDate < new Date()) {
    throw new ValidationError('This loyalty card has expired');
  }
  
  res.json({
    status: 'success',
    data: { loyaltyCard }
  });
}));

/**
 * @route   PUT /api/v1/loyalty-cards/:id
 * @desc    Update loyalty card
 * @access  Private (Card owner only)
 */
router.put('/:id', authenticate, requireRole(['MERCHANT']), authorizeCardOwnership, asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = updateLoyaltyCardSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const { id } = req.params;
  
  // Check if name is unique (if being updated)
  if (value.name) {
    const existingCard = await prisma.loyaltyCard.findFirst({
      where: {
        merchantId: req.user.id,
        name: value.name,
        id: { not: id }
      }
    });
    
    if (existingCard) {
      throw new ConflictError('You already have a loyalty card with this name');
    }
  }
  
  // Calculate new expiry date if validity period is updated
  if (value.validityPeriod !== undefined) {
    value.expiryDate = calculateExpiryDate(value.validityPeriod);
  }
  
  const updatedCard = await prisma.loyaltyCard.update({
    where: { id },
    data: value,
    include: {
      merchant: {
        select: {
          businessName: true,
          logo: true
        }
      },
      _count: {
        select: {
          customers: true,
          transactions: true
        }
      }
    }
  });
  
  logger.logBusiness('loyalty_card_updated', req.user.id, {
    cardId: id,
    updatedFields: Object.keys(value)
  });
  
  res.json({
    status: 'success',
    message: 'Loyalty card updated successfully',
    data: { loyaltyCard: updatedCard }
  });
}));

/**
 * @route   DELETE /api/v1/loyalty-cards/:id
 * @desc    Delete loyalty card
 * @access  Private (Card owner only)
 */
router.delete('/:id', authenticate, requireRole(['MERCHANT']), authorizeCardOwnership, asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  // Check if card has active customers
  const activeCustomers = await prisma.customerLoyaltyCard.count({
    where: {
      loyaltyCardId: id,
      isActive: true
    }
  });
  
  if (activeCustomers > 0) {
    throw new ValidationError('Cannot delete loyalty card with active customers. Deactivate the card instead.');
  }
  
  await prisma.loyaltyCard.delete({
    where: { id }
  });
  
  logger.logBusiness('loyalty_card_deleted', req.user.id, {
    cardId: id
  });
  
  res.json({
    status: 'success',
    message: 'Loyalty card deleted successfully'
  });
}));

/**
 * @route   POST /api/v1/loyalty-cards/:id/enroll
 * @desc    Enroll customer in loyalty card
 * @access  Private (Customers only)
 */
router.post('/:id/enroll', authenticate, requireRole(['CUSTOMER']), asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  // Get loyalty card
  const loyaltyCard = await prisma.loyaltyCard.findUnique({
    where: { id },
    include: {
      merchant: {
        select: {
          businessName: true
        }
      }
    }
  });
  
  if (!loyaltyCard) {
    throw new NotFoundError('Loyalty card not found');
  }
  
  if (!loyaltyCard.isActive) {
    throw new ValidationError('This loyalty card is no longer active');
  }
  
  // Check if card has expired
  if (loyaltyCard.expiryDate && loyaltyCard.expiryDate < new Date()) {
    throw new ValidationError('This loyalty card has expired');
  }
  
  // Check if customer is already enrolled
  const existingEnrollment = await prisma.customerLoyaltyCard.findUnique({
    where: {
      customerId_loyaltyCardId: {
        customerId: req.user.id,
        loyaltyCardId: id
      }
    }
  });
  
  if (existingEnrollment) {
    if (existingEnrollment.isActive) {
      throw new ConflictError('You are already enrolled in this loyalty card');
    } else {
      // Reactivate existing enrollment
      const reactivatedEnrollment = await prisma.customerLoyaltyCard.update({
        where: { id: existingEnrollment.id },
        data: { isActive: true }
      });
      
      logger.logBusiness('loyalty_card_reactivated', req.user.id, {
        cardId: id,
        merchantId: loyaltyCard.merchantId
      });
      
      return res.json({
        status: 'success',
        message: 'Successfully re-enrolled in loyalty card',
        data: { enrollment: reactivatedEnrollment }
      });
    }
  }
  
  // Create new enrollment
  const enrollment = await prisma.customerLoyaltyCard.create({
    data: {
      customerId: req.user.id,
      loyaltyCardId: id
    },
    include: {
      loyaltyCard: {
        select: {
          name: true,
          type: true,
          merchant: {
            select: {
              businessName: true
            }
          }
        }
      }
    }
  });
  
  // Create welcome notification
  await prisma.notification.create({
    data: {
      userId: req.user.id,
      type: 'LOYALTY_CARD',
      title: 'Welcome to the loyalty program!',
      message: `You've successfully joined ${loyaltyCard.merchant.businessName}'s ${loyaltyCard.name} loyalty card.`
    }
  });
  
  logger.logBusiness('loyalty_card_enrolled', req.user.id, {
    cardId: id,
    merchantId: loyaltyCard.merchantId
  });
  
  res.status(201).json({
    status: 'success',
    message: 'Successfully enrolled in loyalty card',
    data: { enrollment }
  });
}));

/**
 * @route   POST /api/v1/loyalty-cards/:id/unenroll
 * @desc    Unenroll customer from loyalty card
 * @access  Private (Customers only)
 */
router.post('/:id/unenroll', authenticate, requireRole(['CUSTOMER']), asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  const enrollment = await prisma.customerLoyaltyCard.findUnique({
    where: {
      customerId_loyaltyCardId: {
        customerId: req.user.id,
        loyaltyCardId: id
      }
    }
  });
  
  if (!enrollment) {
    throw new NotFoundError('You are not enrolled in this loyalty card');
  }
  
  if (!enrollment.isActive) {
    throw new ValidationError('You are already unenrolled from this loyalty card');
  }
  
  // Deactivate enrollment (soft delete)
  await prisma.customerLoyaltyCard.update({
    where: { id: enrollment.id },
    data: { isActive: false }
  });
  
  logger.logBusiness('loyalty_card_unenrolled', req.user.id, {
    cardId: id
  });
  
  res.json({
    status: 'success',
    message: 'Successfully unenrolled from loyalty card'
  });
}));

/**
 * @route   GET /api/v1/loyalty-cards/:id/customers
 * @desc    Get customers enrolled in loyalty card
 * @access  Private (Card owner only)
 */
router.get('/:id/customers', authenticate, requireRole(['MERCHANT']), authorizeCardOwnership, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { page = 1, limit = 20, isActive, sortBy = 'joinedAt', sortOrder = 'desc' } = req.query;
  
  const where = {
    loyaltyCardId: id
  };
  
  if (isActive !== undefined) {
    where.isActive = isActive === 'true';
  }
  
  const customers = await prisma.customerLoyaltyCard.findMany({
    where,
    include: {
      customer: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          avatar: true,
          createdAt: true
        }
      }
    },
    orderBy: { [sortBy]: sortOrder },
    skip: (page - 1) * limit,
    take: parseInt(limit)
  });
  
  const total = await prisma.customerLoyaltyCard.count({ where });
  
  res.json({
    status: 'success',
    data: {
      customers,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
}));

/**
 * @route   GET /api/v1/loyalty-cards/:id/analytics
 * @desc    Get loyalty card analytics
 * @access  Private (Card owner only)
 */
router.get('/:id/analytics', authenticate, requireRole(['MERCHANT']), authorizeCardOwnership, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { period = '30d' } = req.query;
  
  // Calculate date range
  const endDate = new Date();
  const startDate = new Date();
  
  switch (period) {
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(startDate.getDate() - 90);
      break;
    case '1y':
      startDate.setFullYear(startDate.getFullYear() - 1);
      break;
    default:
      startDate.setDate(startDate.getDate() - 30);
  }
  
  // Get basic stats
  const totalCustomers = await prisma.customerLoyaltyCard.count({
    where: { loyaltyCardId: id }
  });
  
  const activeCustomers = await prisma.customerLoyaltyCard.count({
    where: {
      loyaltyCardId: id,
      isActive: true
    }
  });
  
  const newCustomers = await prisma.customerLoyaltyCard.count({
    where: {
      loyaltyCardId: id,
      joinedAt: {
        gte: startDate,
        lte: endDate
      }
    }
  });
  
  // Get transaction stats
  const transactionStats = await prisma.transaction.aggregate({
    where: {
      loyaltyCardId: id,
      createdAt: {
        gte: startDate,
        lte: endDate
      }
    },
    _sum: {
      amount: true,
      points: true
    },
    _count: true
  });
  
  // Get top customers
  const topCustomers = await prisma.customerLoyaltyCard.findMany({
    where: {
      loyaltyCardId: id,
      isActive: true
    },
    include: {
      customer: {
        select: {
          firstName: true,
          lastName: true,
          email: true
        }
      }
    },
    orderBy: {
      totalSpent: 'desc'
    },
    take: 10
  });
  
  const analytics = {
    totalCustomers,
    activeCustomers,
    newCustomers,
    customerRetentionRate: totalCustomers > 0 ? (activeCustomers / totalCustomers * 100).toFixed(2) : 0,
    transactions: {
      total: transactionStats._count || 0,
      totalAmount: transactionStats._sum.amount || 0,
      totalPoints: transactionStats._sum.points || 0,
      averageAmount: transactionStats._count > 0 ? (transactionStats._sum.amount / transactionStats._count).toFixed(2) : 0
    },
    topCustomers,
    period
  };
  
  res.json({
    status: 'success',
    data: { analytics }
  });
}));

module.exports = router;