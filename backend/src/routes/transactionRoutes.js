const express = require('express');
const Joi = require('joi');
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
  requireMerchantVerified
} = require('../middleware/authMiddleware');
const logger = require('../utils/logger');

const router = express.Router();
const prisma = getPrismaClient();

// Validation schemas
const createTransactionSchema = Joi.object({
  loyaltyCardId: Joi.string().uuid().required(),
  customerId: Joi.string().uuid().required(),
  type: Joi.string().valid('EARN', 'REDEEM', 'PURCHASE', 'BONUS', 'REFUND', 'ADJUSTMENT').required(),
  amount: Joi.number().min(0).optional(),
  points: Joi.number().integer().optional(),
  stamps: Joi.number().integer().min(0).optional(),
  description: Joi.string().max(200).optional().allow(''),
  metadata: Joi.object().optional()
});

const earnPointsSchema = Joi.object({
  loyaltyCardId: Joi.string().uuid().required(),
  customerId: Joi.string().uuid().required(),
  amount: Joi.number().min(0.01).required().messages({
    'number.min': 'Purchase amount must be greater than 0'
  }),
  description: Joi.string().max(200).optional().allow(''),
  receiptNumber: Joi.string().max(50).optional().allow('')
});

const earnStampsSchema = Joi.object({
  loyaltyCardId: Joi.string().uuid().required(),
  customerId: Joi.string().uuid().required(),
  stamps: Joi.number().integer().min(1).max(10).required().messages({
    'number.min': 'Must earn at least 1 stamp',
    'number.max': 'Cannot earn more than 10 stamps at once'
  }),
  amount: Joi.number().min(0).optional(),
  description: Joi.string().max(200).optional().allow(''),
  receiptNumber: Joi.string().max(50).optional().allow('')
});

const redeemRewardSchema = Joi.object({
  loyaltyCardId: Joi.string().uuid().required(),
  customerId: Joi.string().uuid().required(),
  rewardType: Joi.string().valid('POINTS', 'STAMPS', 'DISCOUNT', 'FREE_ITEM', 'CASHBACK').required(),
  pointsToRedeem: Joi.when('rewardType', {
    is: 'POINTS',
    then: Joi.number().integer().min(1).required(),
    otherwise: Joi.optional()
  }),
  stampsToRedeem: Joi.when('rewardType', {
    is: 'STAMPS',
    then: Joi.number().integer().min(1).required(),
    otherwise: Joi.optional()
  }),
  rewardValue: Joi.number().min(0).optional(),
  description: Joi.string().max(200).optional().allow('')
});

const searchTransactionsSchema = Joi.object({
  loyaltyCardId: Joi.string().uuid().optional(),
  customerId: Joi.string().uuid().optional(),
  type: Joi.string().valid('EARN', 'REDEEM', 'PURCHASE', 'BONUS', 'REFUND', 'ADJUSTMENT').optional(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  minAmount: Joi.number().min(0).optional(),
  maxAmount: Joi.number().min(0).optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sortBy: Joi.string().valid('createdAt', 'amount', 'points', 'type').default('createdAt'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

// Helper functions
const calculatePoints = (amount, pointsPerDollar = 1) => {
  return Math.floor(amount * pointsPerDollar);
};

const checkCustomerEnrollment = async (customerId, loyaltyCardId) => {
  const enrollment = await prisma.customerLoyaltyCard.findUnique({
    where: {
      customerId_loyaltyCardId: {
        customerId,
        loyaltyCardId
      }
    },
    include: {
      loyaltyCard: {
        select: {
          id: true,
          name: true,
          type: true,
          maxStamps: true,
          pointsPerDollar: true,
          isActive: true,
          expiryDate: true,
          merchantId: true
        }
      }
    }
  });
  
  if (!enrollment) {
    throw new NotFoundError('Customer is not enrolled in this loyalty card');
  }
  
  if (!enrollment.isActive) {
    throw new ValidationError('Customer enrollment is inactive');
  }
  
  if (!enrollment.loyaltyCard.isActive) {
    throw new ValidationError('Loyalty card is inactive');
  }
  
  if (enrollment.loyaltyCard.expiryDate && enrollment.loyaltyCard.expiryDate < new Date()) {
    throw new ValidationError('Loyalty card has expired');
  }
  
  return enrollment;
};

const updateCustomerStats = async (customerId, loyaltyCardId, transaction) => {
  const updateData = {};
  
  if (transaction.type === 'EARN' || transaction.type === 'PURCHASE') {
    if (transaction.points > 0) {
      updateData.currentPoints = { increment: transaction.points };
    }
    if (transaction.stamps > 0) {
      updateData.currentStamps = { increment: transaction.stamps };
    }
    if (transaction.amount > 0) {
      updateData.totalSpent = { increment: transaction.amount };
    }
    updateData.lastTransactionAt = new Date();
  } else if (transaction.type === 'REDEEM') {
    if (transaction.points < 0) {
      updateData.currentPoints = { increment: transaction.points }; // points will be negative
    }
    if (transaction.stamps < 0) {
      updateData.currentStamps = { increment: transaction.stamps }; // stamps will be negative
    }
    updateData.lastTransactionAt = new Date();
  }
  
  if (Object.keys(updateData).length > 0) {
    await prisma.customerLoyaltyCard.update({
      where: {
        customerId_loyaltyCardId: {
          customerId,
          loyaltyCardId
        }
      },
      data: updateData
    });
  }
};

const checkRewardEligibility = async (enrollment, rewardType, pointsToRedeem, stampsToRedeem) => {
  if (rewardType === 'POINTS') {
    if (enrollment.currentPoints < pointsToRedeem) {
      throw new ValidationError(`Insufficient points. Available: ${enrollment.currentPoints}, Required: ${pointsToRedeem}`);
    }
  } else if (rewardType === 'STAMPS') {
    const maxStamps = enrollment.loyaltyCard.maxStamps;
    if (stampsToRedeem > maxStamps) {
      throw new ValidationError(`Cannot redeem more than ${maxStamps} stamps`);
    }
    if (enrollment.currentStamps < stampsToRedeem) {
      throw new ValidationError(`Insufficient stamps. Available: ${enrollment.currentStamps}, Required: ${stampsToRedeem}`);
    }
  }
};

// Routes

/**
 * @route   POST /api/v1/transactions/earn-points
 * @desc    Award points to customer for purchase
 * @access  Private (Merchants only)
 */
router.post('/earn-points', authenticate, requireRole(['MERCHANT']), requireMerchantVerified, asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = earnPointsSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const { loyaltyCardId, customerId, amount, description, receiptNumber } = value;
  
  // Check customer enrollment and get loyalty card details
  const enrollment = await checkCustomerEnrollment(customerId, loyaltyCardId);
  
  // Verify merchant owns the loyalty card
  if (enrollment.loyaltyCard.merchantId !== req.user.id) {
    throw new ForbiddenError('Access denied');
  }
  
  // Calculate points to award
  const pointsToAward = calculatePoints(amount, enrollment.loyaltyCard.pointsPerDollar);
  
  // Create transaction in a database transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create transaction record
    const transaction = await tx.transaction.create({
      data: {
        loyaltyCardId,
        customerId,
        merchantId: req.user.id,
        type: 'EARN',
        amount,
        points: pointsToAward,
        description: description || `Purchase - ${receiptNumber || 'No receipt'}`,
        metadata: {
          receiptNumber,
          pointsPerDollar: enrollment.loyaltyCard.pointsPerDollar
        }
      },
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        loyaltyCard: {
          select: {
            name: true,
            type: true
          }
        }
      }
    });
    
    // Update customer stats
    await updateCustomerStats(customerId, loyaltyCardId, transaction);
    
    // Update customer profile total points
    await tx.customerProfile.update({
      where: { userId: customerId },
      data: {
        totalPoints: { increment: pointsToAward }
      }
    });
    
    return transaction;
  });
  
  // Create notification
  await prisma.notification.create({
    data: {
      userId: customerId,
      type: 'POINTS_EARNED',
      title: 'Points Earned!',
      message: `You earned ${pointsToAward} points from your purchase at ${enrollment.loyaltyCard.name}!`
    }
  });
  
  logger.logBusiness('points_earned', req.user.id, {
    customerId,
    loyaltyCardId,
    amount,
    pointsAwarded: pointsToAward
  });
  
  res.status(201).json({
    status: 'success',
    message: 'Points awarded successfully',
    data: {
      transaction: result,
      pointsAwarded: pointsToAward
    }
  });
}));

/**
 * @route   POST /api/v1/transactions/earn-stamps
 * @desc    Award stamps to customer
 * @access  Private (Merchants only)
 */
router.post('/earn-stamps', authenticate, requireRole(['MERCHANT']), requireMerchantVerified, asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = earnStampsSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const { loyaltyCardId, customerId, stamps, amount, description, receiptNumber } = value;
  
  // Check customer enrollment and get loyalty card details
  const enrollment = await checkCustomerEnrollment(customerId, loyaltyCardId);
  
  // Verify merchant owns the loyalty card
  if (enrollment.loyaltyCard.merchantId !== req.user.id) {
    throw new ForbiddenError('Access denied');
  }
  
  // Verify this is a stamp-based loyalty card
  if (enrollment.loyaltyCard.type !== 'STAMPS') {
    throw new ValidationError('This loyalty card does not use stamps');
  }
  
  // Check if adding stamps would exceed maximum
  const newStampTotal = enrollment.currentStamps + stamps;
  if (newStampTotal > enrollment.loyaltyCard.maxStamps) {
    throw new ValidationError(`Adding ${stamps} stamps would exceed the maximum of ${enrollment.loyaltyCard.maxStamps} stamps`);
  }
  
  // Create transaction in a database transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create transaction record
    const transaction = await tx.transaction.create({
      data: {
        loyaltyCardId,
        customerId,
        merchantId: req.user.id,
        type: 'EARN',
        amount: amount || 0,
        stamps,
        description: description || `Stamps earned - ${receiptNumber || 'No receipt'}`,
        metadata: {
          receiptNumber,
          maxStamps: enrollment.loyaltyCard.maxStamps
        }
      },
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        loyaltyCard: {
          select: {
            name: true,
            type: true,
            maxStamps: true
          }
        }
      }
    });
    
    // Update customer stats
    await updateCustomerStats(customerId, loyaltyCardId, transaction);
    
    return transaction;
  });
  
  // Check if customer completed the stamp card
  const isCompleted = newStampTotal >= enrollment.loyaltyCard.maxStamps;
  
  // Create notification
  const notificationMessage = isCompleted 
    ? `Congratulations! You've completed your ${enrollment.loyaltyCard.name} stamp card and earned a reward!`
    : `You earned ${stamps} stamp${stamps > 1 ? 's' : ''} at ${enrollment.loyaltyCard.name}! ${newStampTotal}/${enrollment.loyaltyCard.maxStamps} stamps collected.`;
  
  await prisma.notification.create({
    data: {
      userId: customerId,
      type: isCompleted ? 'REWARD_EARNED' : 'STAMPS_EARNED',
      title: isCompleted ? 'Stamp Card Completed!' : 'Stamps Earned!',
      message: notificationMessage
    }
  });
  
  logger.logBusiness('stamps_earned', req.user.id, {
    customerId,
    loyaltyCardId,
    stampsAwarded: stamps,
    totalStamps: newStampTotal,
    isCompleted
  });
  
  res.status(201).json({
    status: 'success',
    message: 'Stamps awarded successfully',
    data: {
      transaction: result,
      stampsAwarded: stamps,
      totalStamps: newStampTotal,
      isCompleted
    }
  });
}));

/**
 * @route   POST /api/v1/transactions/redeem
 * @desc    Redeem points/stamps for rewards
 * @access  Private (Merchants only)
 */
router.post('/redeem', authenticate, requireRole(['MERCHANT']), requireMerchantVerified, asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = redeemRewardSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const { loyaltyCardId, customerId, rewardType, pointsToRedeem, stampsToRedeem, rewardValue, description } = value;
  
  // Check customer enrollment and get loyalty card details
  const enrollment = await checkCustomerEnrollment(customerId, loyaltyCardId);
  
  // Verify merchant owns the loyalty card
  if (enrollment.loyaltyCard.merchantId !== req.user.id) {
    throw new ForbiddenError('Access denied');
  }
  
  // Check reward eligibility
  await checkRewardEligibility(enrollment, rewardType, pointsToRedeem, stampsToRedeem);
  
  // Create transaction in a database transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create transaction record
    const transactionData = {
      loyaltyCardId,
      customerId,
      merchantId: req.user.id,
      type: 'REDEEM',
      description: description || `Reward redeemed - ${rewardType}`,
      metadata: {
        rewardType,
        rewardValue
      }
    };
    
    if (rewardType === 'POINTS') {
      transactionData.points = -pointsToRedeem; // Negative to deduct
    } else if (rewardType === 'STAMPS') {
      transactionData.stamps = -stampsToRedeem; // Negative to deduct
    }
    
    const transaction = await tx.transaction.create({
      data: transactionData,
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        loyaltyCard: {
          select: {
            name: true,
            type: true
          }
        }
      }
    });
    
    // Update customer stats
    await updateCustomerStats(customerId, loyaltyCardId, transaction);
    
    return transaction;
  });
  
  // Create notification
  const rewardMessage = rewardType === 'POINTS' 
    ? `You redeemed ${pointsToRedeem} points`
    : `You redeemed ${stampsToRedeem} stamps`;
  
  await prisma.notification.create({
    data: {
      userId: customerId,
      type: 'REWARD_REDEEMED',
      title: 'Reward Redeemed!',
      message: `${rewardMessage} at ${enrollment.loyaltyCard.name}!`
    }
  });
  
  logger.logBusiness('reward_redeemed', req.user.id, {
    customerId,
    loyaltyCardId,
    rewardType,
    pointsRedeemed: pointsToRedeem,
    stampsRedeemed: stampsToRedeem
  });
  
  res.status(201).json({
    status: 'success',
    message: 'Reward redeemed successfully',
    data: {
      transaction: result,
      rewardType,
      pointsRedeemed: pointsToRedeem,
      stampsRedeemed: stampsToRedeem
    }
  });
}));

/**
 * @route   GET /api/v1/transactions
 * @desc    Get transactions (filtered by user role)
 * @access  Private
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
  // Validate query parameters
  const { error, value } = searchTransactionsSchema.validate(req.query);
  if (error) {
    throw new ValidationError('Invalid query parameters', error.details.map(d => d.message));
  }
  
  const { loyaltyCardId, customerId, type, startDate, endDate, minAmount, maxAmount, page, limit, sortBy, sortOrder } = value;
  
  let where = {};
  let include = {
    customer: {
      select: {
        firstName: true,
        lastName: true,
        email: true
      }
    },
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
  };
  
  // Filter based on user role
  if (req.user.role === 'MERCHANT') {
    where.merchantId = req.user.id;
  } else if (req.user.role === 'CUSTOMER') {
    where.customerId = req.user.id;
  }
  
  // Apply filters
  if (loyaltyCardId) where.loyaltyCardId = loyaltyCardId;
  if (customerId && req.user.role !== 'CUSTOMER') where.customerId = customerId;
  if (type) where.type = type;
  
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }
  
  if (minAmount !== undefined || maxAmount !== undefined) {
    where.amount = {};
    if (minAmount !== undefined) where.amount.gte = minAmount;
    if (maxAmount !== undefined) where.amount.lte = maxAmount;
  }
  
  const transactions = await prisma.transaction.findMany({
    where,
    include,
    orderBy: { [sortBy]: sortOrder },
    skip: (page - 1) * limit,
    take: limit
  });
  
  const total = await prisma.transaction.count({ where });
  
  // Calculate summary stats
  const stats = await prisma.transaction.aggregate({
    where,
    _sum: {
      amount: true,
      points: true,
      stamps: true
    },
    _count: {
      _all: true
    }
  });
  
  res.json({
    status: 'success',
    data: {
      transactions,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      summary: {
        totalTransactions: stats._count._all,
        totalAmount: stats._sum.amount || 0,
        totalPoints: stats._sum.points || 0,
        totalStamps: stats._sum.stamps || 0
      }
    }
  });
}));

/**
 * @route   GET /api/v1/transactions/:id
 * @desc    Get transaction by ID
 * @access  Private
 */
router.get('/:id', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  let where = { id };
  
  // Filter based on user role
  if (req.user.role === 'MERCHANT') {
    where.merchantId = req.user.id;
  } else if (req.user.role === 'CUSTOMER') {
    where.customerId = req.user.id;
  }
  
  const transaction = await prisma.transaction.findFirst({
    where,
    include: {
      customer: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true
        }
      },
      merchant: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          merchantProfile: {
            select: {
              businessName: true
            }
          }
        }
      },
      loyaltyCard: {
        select: {
          id: true,
          name: true,
          type: true,
          cardCode: true
        }
      }
    }
  });
  
  if (!transaction) {
    throw new NotFoundError('Transaction not found');
  }
  
  res.json({
    status: 'success',
    data: { transaction }
  });
}));

/**
 * @route   POST /api/v1/transactions/:id/refund
 * @desc    Refund a transaction
 * @access  Private (Merchants only)
 */
router.post('/:id/refund', authenticate, requireRole(['MERCHANT']), requireMerchantVerified, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  
  // Get original transaction
  const originalTransaction = await prisma.transaction.findFirst({
    where: {
      id,
      merchantId: req.user.id,
      type: { in: ['EARN', 'PURCHASE'] }
    },
    include: {
      loyaltyCard: true
    }
  });
  
  if (!originalTransaction) {
    throw new NotFoundError('Transaction not found or cannot be refunded');
  }
  
  // Check if already refunded
  const existingRefund = await prisma.transaction.findFirst({
    where: {
      metadata: {
        path: ['originalTransactionId'],
        equals: id
      },
      type: 'REFUND'
    }
  });
  
  if (existingRefund) {
    throw new ConflictError('Transaction has already been refunded');
  }
  
  // Create refund transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create refund transaction
    const refundTransaction = await tx.transaction.create({
      data: {
        loyaltyCardId: originalTransaction.loyaltyCardId,
        customerId: originalTransaction.customerId,
        merchantId: req.user.id,
        type: 'REFUND',
        amount: originalTransaction.amount ? -originalTransaction.amount : 0,
        points: originalTransaction.points ? -originalTransaction.points : 0,
        stamps: originalTransaction.stamps ? -originalTransaction.stamps : 0,
        description: `Refund: ${originalTransaction.description}`,
        metadata: {
          originalTransactionId: id,
          reason: reason || 'Refund requested'
        }
      },
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        loyaltyCard: {
          select: {
            name: true
          }
        }
      }
    });
    
    // Update customer stats
    await updateCustomerStats(originalTransaction.customerId, originalTransaction.loyaltyCardId, refundTransaction);
    
    // Update customer profile total points if points were refunded
    if (originalTransaction.points > 0) {
      await tx.customerProfile.update({
        where: { userId: originalTransaction.customerId },
        data: {
          totalPoints: { decrement: originalTransaction.points }
        }
      });
    }
    
    return refundTransaction;
  });
  
  // Create notification
  await prisma.notification.create({
    data: {
      userId: originalTransaction.customerId,
      type: 'TRANSACTION_REFUNDED',
      title: 'Transaction Refunded',
      message: `Your transaction at ${originalTransaction.loyaltyCard.name} has been refunded.`
    }
  });
  
  logger.logBusiness('transaction_refunded', req.user.id, {
    originalTransactionId: id,
    customerId: originalTransaction.customerId,
    loyaltyCardId: originalTransaction.loyaltyCardId,
    refundAmount: originalTransaction.amount,
    refundPoints: originalTransaction.points
  });
  
  res.status(201).json({
    status: 'success',
    message: 'Transaction refunded successfully',
    data: { refundTransaction: result }
  });
}));

/**
 * @route   GET /api/v1/transactions/analytics/summary
 * @desc    Get transaction analytics summary
 * @access  Private (Merchants only)
 */
router.get('/analytics/summary', authenticate, requireRole(['MERCHANT']), asyncHandler(async (req, res) => {
  const { period = '30d', loyaltyCardId } = req.query;
  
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
  
  const where = {
    merchantId: req.user.id,
    createdAt: {
      gte: startDate,
      lte: endDate
    }
  };
  
  if (loyaltyCardId) {
    where.loyaltyCardId = loyaltyCardId;
  }
  
  // Get transaction stats by type
  const transactionsByType = await prisma.transaction.groupBy({
    by: ['type'],
    where,
    _sum: {
      amount: true,
      points: true,
      stamps: true
    },
    _count: {
      _all: true
    }
  });
  
  // Get daily transaction trends
  const dailyStats = await prisma.$queryRaw`
    SELECT 
      DATE("createdAt") as date,
      COUNT(*) as transactions,
      SUM(COALESCE("amount", 0)) as total_amount,
      SUM(COALESCE("points", 0)) as total_points
    FROM "Transaction"
    WHERE "merchantId" = ${req.user.id}
      AND "createdAt" >= ${startDate}
      AND "createdAt" <= ${endDate}
      ${loyaltyCardId ? `AND "loyaltyCardId" = '${loyaltyCardId}'` : ''}
    GROUP BY DATE("createdAt")
    ORDER BY date ASC
  `;
  
  // Get top customers
  const topCustomers = await prisma.transaction.groupBy({
    by: ['customerId'],
    where,
    _sum: {
      amount: true,
      points: true
    },
    _count: {
      _all: true
    },
    orderBy: {
      _sum: {
        amount: 'desc'
      }
    },
    take: 10
  });
  
  // Get customer details for top customers
  const customerIds = topCustomers.map(c => c.customerId);
  const customers = await prisma.user.findMany({
    where: {
      id: { in: customerIds }
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true
    }
  });
  
  // Combine customer data with stats
  const topCustomersWithDetails = topCustomers.map(stat => {
    const customer = customers.find(c => c.id === stat.customerId);
    return {
      ...stat,
      customer
    };
  });
  
  const analytics = {
    period,
    transactionsByType,
    dailyStats,
    topCustomers: topCustomersWithDetails,
    summary: {
      totalTransactions: transactionsByType.reduce((sum, t) => sum + t._count._all, 0),
      totalRevenue: transactionsByType.reduce((sum, t) => sum + (t._sum.amount || 0), 0),
      totalPointsAwarded: transactionsByType.reduce((sum, t) => sum + Math.max(0, t._sum.points || 0), 0),
      totalPointsRedeemed: Math.abs(transactionsByType.reduce((sum, t) => sum + Math.min(0, t._sum.points || 0), 0))
    }
  };
  
  res.json({
    status: 'success',
    data: { analytics }
  });
}));

module.exports = router;