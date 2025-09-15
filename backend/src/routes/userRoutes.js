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
  requireEmailVerified,
  requireMerchantVerified
} = require('../middleware/authMiddleware');
const logger = require('../utils/logger');

const router = express.Router();
const prisma = getPrismaClient();

// Validation schemas
const updateProfileSchema = Joi.object({
  firstName: Joi.string().min(2).max(50).optional(),
  lastName: Joi.string().min(2).max(50).optional(),
  phone: Joi.string().pattern(new RegExp('^[+]?[1-9]\\d{1,14}$')).optional().allow(''),
  avatar: Joi.string().uri().optional().allow(''),
  dateOfBirth: Joi.date().max('now').optional(),
  gender: Joi.string().valid('MALE', 'FEMALE', 'OTHER').optional()
});

const updateMerchantProfileSchema = Joi.object({
  businessName: Joi.string().min(2).max(100).optional(),
  businessType: Joi.string().max(50).optional(),
  description: Joi.string().max(500).optional().allow(''),
  website: Joi.string().uri().optional().allow(''),
  logo: Joi.string().uri().optional().allow(''),
  address: Joi.string().max(200).optional().allow(''),
  city: Joi.string().max(100).optional().allow(''),
  state: Joi.string().max(100).optional().allow(''),
  country: Joi.string().max(100).optional().allow(''),
  postalCode: Joi.string().max(20).optional().allow(''),
  phone: Joi.string().pattern(new RegExp('^[+]?[1-9]\\d{1,14}$')).optional().allow('')
});

const searchUsersSchema = Joi.object({
  query: Joi.string().min(1).max(100).optional(),
  role: Joi.string().valid('CUSTOMER', 'MERCHANT', 'ADMIN').optional(),
  isActive: Joi.boolean().optional(),
  isEmailVerified: Joi.boolean().optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sortBy: Joi.string().valid('createdAt', 'firstName', 'lastName', 'email', 'lastLoginAt').default('createdAt'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

// Routes

/**
 * @route   GET /api/v1/users/profile
 * @desc    Get current user's detailed profile
 * @access  Private
 */
router.get('/profile', authenticate, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      role: true,
      isActive: true,
      isEmailVerified: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      merchantProfile: {
        select: {
          id: true,
          businessName: true,
          businessType: true,
          description: true,
          website: true,
          logo: true,
          address: true,
          city: true,
          state: true,
          country: true,
          postalCode: true,
          phone: true,
          isVerified: true,
          verifiedAt: true,
          _count: {
            select: {
              loyaltyCards: true,
              customers: true
            }
          }
        }
      },
      customerProfile: {
        select: {
          id: true,
          dateOfBirth: true,
          gender: true,
          totalPoints: true,
          totalSpent: true,
          membershipTier: true,
          referralCode: true,
          _count: {
            select: {
              loyaltyCards: true,
              transactions: true,
              referrals: true
            }
          }
        }
      }
    }
  });
  
  if (!user) {
    throw new NotFoundError('User not found');
  }
  
  res.json({
    status: 'success',
    data: { user }
  });
}));

/**
 * @route   PUT /api/v1/users/profile
 * @desc    Update current user's profile
 * @access  Private
 */
router.put('/profile', authenticate, asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = updateProfileSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const updateData = {};
  const customerProfileData = {};
  
  // Separate user fields from customer profile fields
  const { dateOfBirth, gender, ...userFields } = value;
  
  // Add user fields to update data
  Object.keys(userFields).forEach(key => {
    if (userFields[key] !== undefined) {
      updateData[key] = userFields[key];
    }
  });
  
  // Add customer profile fields
  if (dateOfBirth !== undefined) customerProfileData.dateOfBirth = dateOfBirth;
  if (gender !== undefined) customerProfileData.gender = gender;
  
  // Update user in transaction
  const updatedUser = await prisma.$transaction(async (tx) => {
    // Update user
    const user = await tx.user.update({
      where: { id: req.user.id },
      data: updateData
    });
    
    // Update customer profile if needed and user is customer
    if (Object.keys(customerProfileData).length > 0 && req.user.role === 'CUSTOMER') {
      await tx.customerProfile.upsert({
        where: { userId: req.user.id },
        update: customerProfileData,
        create: {
          userId: req.user.id,
          ...customerProfileData
        }
      });
    }
    
    return user;
  });
  
  // Get updated user with profile
  const userWithProfile = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      role: true,
      isActive: true,
      isEmailVerified: true,
      updatedAt: true,
      customerProfile: {
        select: {
          dateOfBirth: true,
          gender: true,
          totalPoints: true,
          membershipTier: true
        }
      }
    }
  });
  
  logger.logBusiness('profile_updated', req.user.id, {
    updatedFields: Object.keys(value)
  });
  
  res.json({
    status: 'success',
    message: 'Profile updated successfully',
    data: { user: userWithProfile }
  });
}));

/**
 * @route   PUT /api/v1/users/merchant-profile
 * @desc    Update merchant profile
 * @access  Private (Merchants only)
 */
router.put('/merchant-profile', authenticate, requireRole(['MERCHANT']), asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = updateMerchantProfileSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  // Check if business name is unique (if provided)
  if (value.businessName) {
    const existingMerchant = await prisma.merchantProfile.findFirst({
      where: {
        businessName: value.businessName,
        userId: { not: req.user.id }
      }
    });
    
    if (existingMerchant) {
      throw new ConflictError('Business name already exists');
    }
  }
  
  // Update merchant profile
  const updatedProfile = await prisma.merchantProfile.upsert({
    where: { userId: req.user.id },
    update: value,
    create: {
      userId: req.user.id,
      ...value
    }
  });
  
  logger.logBusiness('merchant_profile_updated', req.user.id, {
    updatedFields: Object.keys(value)
  });
  
  res.json({
    status: 'success',
    message: 'Merchant profile updated successfully',
    data: { merchantProfile: updatedProfile }
  });
}));

/**
 * @route   GET /api/v1/users/stats
 * @desc    Get user statistics
 * @access  Private
 */
router.get('/stats', authenticate, asyncHandler(async (req, res) => {
  let stats = {};
  
  if (req.user.role === 'CUSTOMER') {
    // Customer statistics
    const customerStats = await prisma.customerProfile.findUnique({
      where: { userId: req.user.id },
      select: {
        totalPoints: true,
        totalSpent: true,
        membershipTier: true,
        _count: {
          select: {
            loyaltyCards: true,
            transactions: true,
            referrals: true
          }
        }
      }
    });
    
    // Get recent transactions
    const recentTransactions = await prisma.transaction.findMany({
      where: { customerId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        type: true,
        amount: true,
        points: true,
        description: true,
        createdAt: true,
        loyaltyCard: {
          select: {
            name: true,
            merchant: {
              select: {
                businessName: true
              }
            }
          }
        }
      }
    });
    
    // Get active loyalty cards
    const activeLoyaltyCards = await prisma.customerLoyaltyCard.count({
      where: {
        customerId: req.user.id,
        isActive: true
      }
    });
    
    stats = {
      totalPoints: customerStats?.totalPoints || 0,
      totalSpent: customerStats?.totalSpent || 0,
      membershipTier: customerStats?.membershipTier || 'BRONZE',
      totalLoyaltyCards: customerStats?._count.loyaltyCards || 0,
      activeLoyaltyCards,
      totalTransactions: customerStats?._count.transactions || 0,
      totalReferrals: customerStats?._count.referrals || 0,
      recentTransactions
    };
  } else if (req.user.role === 'MERCHANT') {
    // Merchant statistics
    const merchantStats = await prisma.merchantProfile.findUnique({
      where: { userId: req.user.id },
      select: {
        _count: {
          select: {
            loyaltyCards: true,
            customers: true
          }
        }
      }
    });
    
    // Get total transactions and revenue
    const transactionStats = await prisma.transaction.aggregate({
      where: {
        loyaltyCard: {
          merchantId: req.user.id
        }
      },
      _sum: {
        amount: true
      },
      _count: true
    });
    
    // Get recent transactions
    const recentTransactions = await prisma.transaction.findMany({
      where: {
        loyaltyCard: {
          merchantId: req.user.id
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        type: true,
        amount: true,
        points: true,
        description: true,
        createdAt: true,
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
    
    // Get active loyalty cards
    const activeLoyaltyCards = await prisma.loyaltyCard.count({
      where: {
        merchantId: req.user.id,
        isActive: true
      }
    });
    
    stats = {
      totalLoyaltyCards: merchantStats?._count.loyaltyCards || 0,
      activeLoyaltyCards,
      totalCustomers: merchantStats?._count.customers || 0,
      totalTransactions: transactionStats._count || 0,
      totalRevenue: transactionStats._sum.amount || 0,
      recentTransactions
    };
  }
  
  res.json({
    status: 'success',
    data: { stats }
  });
}));

/**
 * @route   GET /api/v1/users/notifications
 * @desc    Get user notifications
 * @access  Private
 */
router.get('/notifications', authenticate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, unreadOnly = false } = req.query;
  
  const where = {
    userId: req.user.id
  };
  
  if (unreadOnly === 'true') {
    where.isRead = false;
  }
  
  const notifications = await prisma.notification.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip: (page - 1) * limit,
    take: parseInt(limit),
    select: {
      id: true,
      type: true,
      title: true,
      message: true,
      data: true,
      isRead: true,
      createdAt: true
    }
  });
  
  const total = await prisma.notification.count({ where });
  const unreadCount = await prisma.notification.count({
    where: {
      userId: req.user.id,
      isRead: false
    }
  });
  
  res.json({
    status: 'success',
    data: {
      notifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      },
      unreadCount
    }
  });
}));

/**
 * @route   PUT /api/v1/users/notifications/:id/read
 * @desc    Mark notification as read
 * @access  Private
 */
router.put('/notifications/:id/read', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  const notification = await prisma.notification.findFirst({
    where: {
      id,
      userId: req.user.id
    }
  });
  
  if (!notification) {
    throw new NotFoundError('Notification not found');
  }
  
  await prisma.notification.update({
    where: { id },
    data: { isRead: true }
  });
  
  res.json({
    status: 'success',
    message: 'Notification marked as read'
  });
}));

/**
 * @route   PUT /api/v1/users/notifications/read-all
 * @desc    Mark all notifications as read
 * @access  Private
 */
router.put('/notifications/read-all', authenticate, asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({
    where: {
      userId: req.user.id,
      isRead: false
    },
    data: { isRead: true }
  });
  
  res.json({
    status: 'success',
    message: 'All notifications marked as read'
  });
}));

/**
 * @route   DELETE /api/v1/users/notifications/:id
 * @desc    Delete notification
 * @access  Private
 */
router.delete('/notifications/:id', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  const notification = await prisma.notification.findFirst({
    where: {
      id,
      userId: req.user.id
    }
  });
  
  if (!notification) {
    throw new NotFoundError('Notification not found');
  }
  
  await prisma.notification.delete({
    where: { id }
  });
  
  res.json({
    status: 'success',
    message: 'Notification deleted'
  });
}));

/**
 * @route   GET /api/v1/users/referrals
 * @desc    Get user referrals (customers only)
 * @access  Private (Customers only)
 */
router.get('/referrals', authenticate, requireRole(['CUSTOMER']), asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  
  const referrals = await prisma.referral.findMany({
    where: { referrerId: req.user.id },
    orderBy: { createdAt: 'desc' },
    skip: (page - 1) * limit,
    take: parseInt(limit),
    select: {
      id: true,
      referralCode: true,
      bonusAwarded: true,
      createdAt: true,
      referred: {
        select: {
          firstName: true,
          lastName: true,
          email: true,
          createdAt: true
        }
      }
    }
  });
  
  const total = await prisma.referral.count({
    where: { referrerId: req.user.id }
  });
  
  const totalBonus = await prisma.referral.aggregate({
    where: { referrerId: req.user.id },
    _sum: { bonusAwarded: true }
  });
  
  res.json({
    status: 'success',
    data: {
      referrals,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      },
      totalBonus: totalBonus._sum.bonusAwarded || 0
    }
  });
}));

/**
 * @route   DELETE /api/v1/users/account
 * @desc    Delete user account
 * @access  Private
 */
router.delete('/account', authenticate, asyncHandler(async (req, res) => {
  const { password } = req.body;
  
  if (!password) {
    throw new ValidationError('Password is required to delete account');
  }
  
  // Verify password
  const user = await prisma.user.findUnique({
    where: { id: req.user.id }
  });
  
  const bcrypt = require('bcryptjs');
  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    throw new ValidationError('Invalid password');
  }
  
  // Soft delete user (deactivate)
  await prisma.user.update({
    where: { id: req.user.id },
    data: {
      isActive: false,
      email: `deleted_${Date.now()}_${user.email}` // Prevent email conflicts
    }
  });
  
  // Delete all refresh tokens
  await prisma.refreshToken.deleteMany({
    where: { userId: req.user.id }
  });
  
  logger.logAuth('account_deleted', req.user.id, req.ip, true);
  
  res.json({
    status: 'success',
    message: 'Account deleted successfully'
  });
}));

// Admin routes

/**
 * @route   GET /api/v1/users
 * @desc    Get all users (Admin only)
 * @access  Private (Admin only)
 */
router.get('/', authenticate, requireRole(['ADMIN']), asyncHandler(async (req, res) => {
  // Validate query parameters
  const { error, value } = searchUsersSchema.validate(req.query);
  if (error) {
    throw new ValidationError('Invalid query parameters', error.details.map(d => d.message));
  }
  
  const { query, role, isActive, isEmailVerified, page, limit, sortBy, sortOrder } = value;
  
  const where = {};
  
  // Build where clause
  if (query) {
    where.OR = [
      { firstName: { contains: query, mode: 'insensitive' } },
      { lastName: { contains: query, mode: 'insensitive' } },
      { email: { contains: query, mode: 'insensitive' } }
    ];
  }
  
  if (role) where.role = role;
  if (isActive !== undefined) where.isActive = isActive;
  if (isEmailVerified !== undefined) where.isEmailVerified = isEmailVerified;
  
  const users = await prisma.user.findMany({
    where,
    orderBy: { [sortBy]: sortOrder },
    skip: (page - 1) * limit,
    take: limit,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      isActive: true,
      isEmailVerified: true,
      lastLoginAt: true,
      createdAt: true,
      merchantProfile: {
        select: {
          businessName: true,
          isVerified: true
        }
      },
      customerProfile: {
        select: {
          totalPoints: true,
          membershipTier: true
        }
      }
    }
  });
  
  const total = await prisma.user.count({ where });
  
  res.json({
    status: 'success',
    data: {
      users,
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
 * @route   GET /api/v1/users/:id
 * @desc    Get user by ID (Admin only)
 * @access  Private (Admin only)
 */
router.get('/:id', authenticate, requireRole(['ADMIN']), asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      role: true,
      isActive: true,
      isEmailVerified: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      merchantProfile: true,
      customerProfile: true
    }
  });
  
  if (!user) {
    throw new NotFoundError('User not found');
  }
  
  res.json({
    status: 'success',
    data: { user }
  });
}));

/**
 * @route   PUT /api/v1/users/:id/status
 * @desc    Update user status (Admin only)
 * @access  Private (Admin only)
 */
router.put('/:id/status', authenticate, requireRole(['ADMIN']), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isActive } = req.body;
  
  if (typeof isActive !== 'boolean') {
    throw new ValidationError('isActive must be a boolean');
  }
  
  const user = await prisma.user.findUnique({
    where: { id }
  });
  
  if (!user) {
    throw new NotFoundError('User not found');
  }
  
  // Prevent admin from deactivating themselves
  if (id === req.user.id && !isActive) {
    throw new ForbiddenError('Cannot deactivate your own account');
  }
  
  await prisma.user.update({
    where: { id },
    data: { isActive }
  });
  
  // If deactivating, remove all refresh tokens
  if (!isActive) {
    await prisma.refreshToken.deleteMany({
      where: { userId: id }
    });
  }
  
  logger.logAuth('user_status_changed', id, req.ip, true, {
    changedBy: req.user.id,
    newStatus: isActive
  });
  
  res.json({
    status: 'success',
    message: `User ${isActive ? 'activated' : 'deactivated'} successfully`
  });
}));

module.exports = router;