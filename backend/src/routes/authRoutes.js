const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const Joi = require('joi');
const { getPrismaClient } = require('../config/database');
const { 
  asyncHandler, 
  ValidationError, 
  AuthenticationError, 
  ConflictError,
  NotFoundError
} = require('../middleware/errorMiddleware');
const { authenticate, authRateLimit } = require('../middleware/authMiddleware');
const logger = require('../utils/logger');

const router = express.Router();
const prisma = getPrismaClient();

// Validation schemas
const registerSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required'
  }),
  password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]')).required().messages({
    'string.min': 'Password must be at least 8 characters long',
    'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
    'any.required': 'Password is required'
  }),
  firstName: Joi.string().min(2).max(50).required().messages({
    'string.min': 'First name must be at least 2 characters long',
    'string.max': 'First name cannot exceed 50 characters',
    'any.required': 'First name is required'
  }),
  lastName: Joi.string().min(2).max(50).required().messages({
    'string.min': 'Last name must be at least 2 characters long',
    'string.max': 'Last name cannot exceed 50 characters',
    'any.required': 'Last name is required'
  }),
  phone: Joi.string().pattern(new RegExp('^[+]?[1-9]\d{1,14}$')).optional().messages({
    'string.pattern.base': 'Please provide a valid phone number'
  }),
  role: Joi.string().valid('CUSTOMER', 'MERCHANT').default('CUSTOMER'),
  businessName: Joi.when('role', {
    is: 'MERCHANT',
    then: Joi.string().min(2).max(100).required().messages({
      'string.min': 'Business name must be at least 2 characters long',
      'string.max': 'Business name cannot exceed 100 characters',
      'any.required': 'Business name is required for merchants'
    }),
    otherwise: Joi.optional()
  }),
  businessType: Joi.when('role', {
    is: 'MERCHANT',
    then: Joi.string().max(50).optional(),
    otherwise: Joi.optional()
  }),
  referralCode: Joi.string().optional()
});

const loginSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required'
  }),
  password: Joi.string().required().messages({
    'any.required': 'Password is required'
  })
});

const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required'
  })
});

const resetPasswordSchema = Joi.object({
  token: Joi.string().required().messages({
    'any.required': 'Reset token is required'
  }),
  password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]')).required().messages({
    'string.min': 'Password must be at least 8 characters long',
    'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
    'any.required': 'Password is required'
  })
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    'any.required': 'Current password is required'
  }),
  newPassword: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]')).required().messages({
    'string.min': 'New password must be at least 8 characters long',
    'string.pattern.base': 'New password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
    'any.required': 'New password is required'
  })
});

// Helper functions
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
  
  const refreshToken = jwt.sign(
    { userId, type: 'refresh' },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' }
  );
  
  return { accessToken, refreshToken };
};

const generateReferralCode = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

const hashPassword = async (password) => {
  const saltRounds = 12;
  return await bcrypt.hash(password, saltRounds);
};

const comparePassword = async (password, hashedPassword) => {
  return await bcrypt.compare(password, hashedPassword);
};

// Routes

/**
 * @route   POST /api/v1/auth/register
 * @desc    Register a new user (customer or merchant)
 * @access  Public
 */
router.post('/register', authRateLimit(10, 15 * 60 * 1000), asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = registerSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const { email, password, firstName, lastName, phone, role, businessName, businessType, referralCode } = value;
  
  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email: email.toLowerCase() }
  });
  
  if (existingUser) {
    throw new ConflictError('User with this email already exists');
  }
  
  // Hash password
  const hashedPassword = await hashPassword(password);
  
  // Generate unique referral code for customers
  let userReferralCode = null;
  if (role === 'CUSTOMER') {
    let isUnique = false;
    while (!isUnique) {
      userReferralCode = generateReferralCode();
      const existing = await prisma.customerProfile.findUnique({
        where: { referralCode: userReferralCode }
      });
      if (!existing) isUnique = true;
    }
  }
  
  // Handle referral if provided
  let referrer = null;
  if (referralCode && role === 'CUSTOMER') {
    referrer = await prisma.customerProfile.findUnique({
      where: { referralCode },
      include: { user: true }
    });
  }
  
  // Create user with profile in a transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create user
    const user = await tx.user.create({
      data: {
        email: email.toLowerCase(),
        password: hashedPassword,
        firstName,
        lastName,
        phone,
        role
      }
    });
    
    // Create role-specific profile
    if (role === 'MERCHANT') {
      await tx.merchantProfile.create({
        data: {
          userId: user.id,
          businessName,
          businessType
        }
      });
    } else {
      await tx.customerProfile.create({
        data: {
          userId: user.id,
          referralCode: userReferralCode
        }
      });
    }
    
    // Handle referral bonus
    if (referrer && role === 'CUSTOMER') {
      await tx.referral.create({
        data: {
          referrerId: referrer.userId,
          referredId: user.id,
          referralCode
        }
      });
      
      // Award referral bonus (example: 100 points)
      await tx.customerProfile.update({
        where: { userId: referrer.userId },
        data: {
          totalPoints: {
            increment: 100
          }
        }
      });
      
      // Create notification for referrer
      await tx.notification.create({
        data: {
          userId: referrer.userId,
          type: 'REFERRAL',
          title: 'Referral Bonus Earned!',
          message: `You earned 100 points for referring ${firstName} ${lastName}!`
        }
      });
    }
    
    return user;
  });
  
  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(result.id);
  
  // Store refresh token
  await prisma.refreshToken.create({
    data: {
      userId: result.id,
      token: refreshToken,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
    }
  });
  
  // Log successful registration
  logger.logAuth('user_registered', result.id, req.ip, true, {
    role,
    hasReferral: !!referralCode
  });
  
  // Get user with profile for response
  const userWithProfile = await prisma.user.findUnique({
    where: { id: result.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      isActive: true,
      isEmailVerified: true,
      createdAt: true,
      merchantProfile: {
        select: {
          id: true,
          businessName: true,
          businessType: true,
          isVerified: true
        }
      },
      customerProfile: {
        select: {
          id: true,
          totalPoints: true,
          membershipTier: true,
          referralCode: true
        }
      }
    }
  });
  
  res.status(201).json({
    status: 'success',
    message: 'User registered successfully',
    data: {
      user: userWithProfile,
      tokens: {
        accessToken,
        refreshToken
      }
    }
  });
}));

/**
 * @route   POST /api/v1/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', authRateLimit(5, 15 * 60 * 1000), asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = loginSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const { email, password } = value;
  
  // Find user with profile
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      merchantProfile: {
        select: {
          id: true,
          businessName: true,
          businessType: true,
          isVerified: true
        }
      },
      customerProfile: {
        select: {
          id: true,
          totalPoints: true,
          membershipTier: true,
          referralCode: true
        }
      }
    }
  });
  
  if (!user) {
    logger.logAuth('login_failed', null, req.ip, false, {
      email,
      reason: 'user_not_found'
    });
    throw new AuthenticationError('Invalid email or password');
  }
  
  // Check password
  const isPasswordValid = await comparePassword(password, user.password);
  if (!isPasswordValid) {
    logger.logAuth('login_failed', user.id, req.ip, false, {
      reason: 'invalid_password'
    });
    throw new AuthenticationError('Invalid email or password');
  }
  
  // Check if user is active
  if (!user.isActive) {
    logger.logAuth('login_failed', user.id, req.ip, false, {
      reason: 'account_deactivated'
    });
    throw new AuthenticationError('Account is deactivated');
  }
  
  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user.id);
  
  // Store refresh token
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshToken,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
    }
  });
  
  // Update last login
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() }
  });
  
  // Log successful login
  logger.logAuth('user_logged_in', user.id, req.ip, true, {
    role: user.role
  });
  
  // Remove password from response
  const { password: _, ...userWithoutPassword } = user;
  
  res.json({
    status: 'success',
    message: 'Login successful',
    data: {
      user: userWithoutPassword,
      tokens: {
        accessToken,
        refreshToken
      }
    }
  });
}));

/**
 * @route   POST /api/v1/auth/refresh
 * @desc    Refresh access token
 * @access  Public
 */
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  
  if (!refreshToken) {
    throw new AuthenticationError('Refresh token required');
  }
  
  // Verify refresh token
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
  } catch (error) {
    throw new AuthenticationError('Invalid refresh token');
  }
  
  // Check if refresh token exists in database
  const storedToken = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    include: { user: true }
  });
  
  if (!storedToken || storedToken.expiresAt < new Date()) {
    // Clean up expired token
    if (storedToken) {
      await prisma.refreshToken.delete({
        where: { id: storedToken.id }
      });
    }
    throw new AuthenticationError('Refresh token expired or invalid');
  }
  
  // Generate new tokens
  const { accessToken, refreshToken: newRefreshToken } = generateTokens(storedToken.userId);
  
  // Update refresh token in database
  await prisma.refreshToken.update({
    where: { id: storedToken.id },
    data: {
      token: newRefreshToken,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
    }
  });
  
  logger.logAuth('token_refreshed', storedToken.userId, req.ip, true);
  
  res.json({
    status: 'success',
    message: 'Tokens refreshed successfully',
    data: {
      tokens: {
        accessToken,
        refreshToken: newRefreshToken
      }
    }
  });
}));

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user (invalidate refresh token)
 * @access  Private
 */
router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  
  if (refreshToken) {
    // Delete specific refresh token
    await prisma.refreshToken.deleteMany({
      where: {
        userId: req.user.id,
        token: refreshToken
      }
    });
  } else {
    // Delete all refresh tokens for user (logout from all devices)
    await prisma.refreshToken.deleteMany({
      where: { userId: req.user.id }
    });
  }
  
  logger.logAuth('user_logged_out', req.user.id, req.ip, true);
  
  res.json({
    status: 'success',
    message: 'Logout successful'
  });
}));

/**
 * @route   POST /api/v1/auth/change-password
 * @desc    Change user password
 * @access  Private
 */
router.post('/change-password', authenticate, asyncHandler(async (req, res) => {
  // Validate request body
  const { error, value } = changePasswordSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Validation failed', error.details.map(d => d.message));
  }
  
  const { currentPassword, newPassword } = value;
  
  // Get user with password
  const user = await prisma.user.findUnique({
    where: { id: req.user.id }
  });
  
  // Verify current password
  const isCurrentPasswordValid = await comparePassword(currentPassword, user.password);
  if (!isCurrentPasswordValid) {
    throw new AuthenticationError('Current password is incorrect');
  }
  
  // Hash new password
  const hashedNewPassword = await hashPassword(newPassword);
  
  // Update password
  await prisma.user.update({
    where: { id: req.user.id },
    data: { password: hashedNewPassword }
  });
  
  // Invalidate all refresh tokens (force re-login on all devices)
  await prisma.refreshToken.deleteMany({
    where: { userId: req.user.id }
  });
  
  logger.logAuth('password_changed', req.user.id, req.ip, true);
  
  res.json({
    status: 'success',
    message: 'Password changed successfully. Please login again.'
  });
}));

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', authenticate, asyncHandler(async (req, res) => {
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
          verifiedAt: true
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
          referralCode: true
        }
      }
    }
  });
  
  res.json({
    status: 'success',
    data: { user }
  });
}));

/**
 * @route   GET /api/v1/auth/verify-token
 * @desc    Verify if token is valid
 * @access  Private
 */
router.get('/verify-token', authenticate, asyncHandler(async (req, res) => {
  res.json({
    status: 'success',
    message: 'Token is valid',
    data: {
      user: {
        id: req.user.id,
        email: req.user.email,
        role: req.user.role,
        isActive: req.user.isActive
      }
    }
  });
}));

module.exports = router;