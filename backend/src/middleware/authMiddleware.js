const jwt = require('jsonwebtoken');
const { getPrismaClient } = require('../config/database');
const { AuthenticationError, AuthorizationError } = require('./errorMiddleware');
const logger = require('../utils/logger');

const prisma = getPrismaClient();

// Verify JWT token and attach user to request
const authenticate = async (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthenticationError('Access token required');
    }
    
    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    if (!token) {
      throw new AuthenticationError('Access token required');
    }
    
    // Verify token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new AuthenticationError('Token expired');
      } else if (error.name === 'JsonWebTokenError') {
        throw new AuthenticationError('Invalid token');
      } else {
        throw new AuthenticationError('Token verification failed');
      }
    }
    
    // Get user from database
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        isEmailVerified: true,
        merchantProfile: {
          select: {
            id: true,
            businessName: true,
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
      throw new AuthenticationError('User not found');
    }
    
    if (!user.isActive) {
      throw new AuthenticationError('Account is deactivated');
    }
    
    // Update last login time
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });
    
    // Attach user to request
    req.user = user;
    
    // Log successful authentication
    logger.logAuth('token_verified', user.id, req.ip, true, {
      role: user.role,
      endpoint: req.originalUrl
    });
    
    next();
  } catch (error) {
    // Log failed authentication
    logger.logAuth('token_verification_failed', null, req.ip, false, {
      error: error.message,
      endpoint: req.originalUrl
    });
    
    next(error);
  }
};

// Optional authentication (doesn't throw error if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // No token provided, continue without user
    }
    
    // If token is provided, verify it
    await authenticate(req, res, next);
  } catch (error) {
    // If token is invalid, continue without user (don't throw error)
    logger.logAuth('optional_auth_failed', null, req.ip, false, {
      error: error.message,
      endpoint: req.originalUrl
    });
    next();
  }
};

// Authorize specific roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }
    
    if (!roles.includes(req.user.role)) {
      logger.logSecurity('unauthorized_access_attempt', 'medium', {
        userId: req.user.id,
        userRole: req.user.role,
        requiredRoles: roles,
        endpoint: req.originalUrl,
        ip: req.ip
      });
      
      return next(new AuthorizationError('Insufficient permissions'));
    }
    
    next();
  };
};

// Check if user owns the resource or is admin
const authorizeOwnerOrAdmin = (resourceUserIdField = 'userId') => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }
    
    // Admin can access everything
    if (req.user.role === 'ADMIN') {
      return next();
    }
    
    // Check if user owns the resource
    const resourceUserId = req.params[resourceUserIdField] || req.body[resourceUserIdField];
    
    if (resourceUserId && resourceUserId !== req.user.id) {
      logger.logSecurity('resource_access_denied', 'medium', {
        userId: req.user.id,
        resourceUserId,
        endpoint: req.originalUrl,
        ip: req.ip
      });
      
      return next(new AuthorizationError('Access denied to this resource'));
    }
    
    next();
  };
};

// Check if merchant owns the loyalty card
const authorizeMerchantCard = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }
    
    // Admin can access everything
    if (req.user.role === 'ADMIN') {
      return next();
    }
    
    // Only merchants can manage loyalty cards
    if (req.user.role !== 'MERCHANT') {
      return next(new AuthorizationError('Merchant access required'));
    }
    
    const cardId = req.params.cardId || req.params.id;
    
    if (!cardId) {
      return next(new AuthorizationError('Card ID required'));
    }
    
    // Check if merchant owns the card
    const card = await prisma.loyaltyCard.findUnique({
      where: { id: cardId },
      select: { merchantId: true }
    });
    
    if (!card) {
      return next(new AuthorizationError('Loyalty card not found'));
    }
    
    if (card.merchantId !== req.user.id) {
      logger.logSecurity('unauthorized_card_access', 'medium', {
        userId: req.user.id,
        cardId,
        cardMerchantId: card.merchantId,
        endpoint: req.originalUrl,
        ip: req.ip
      });
      
      return next(new AuthorizationError('Access denied to this loyalty card'));
    }
    
    next();
  } catch (error) {
    next(error);
  }
};

// Check if user is enrolled in the loyalty card
const authorizeCardEnrollment = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }
    
    // Admin can access everything
    if (req.user.role === 'ADMIN') {
      return next();
    }
    
    const cardId = req.params.cardId || req.params.id;
    const customerId = req.params.customerId || req.user.id;
    
    if (!cardId) {
      return next(new AuthorizationError('Card ID required'));
    }
    
    // Merchants can access their own cards' enrollments
    if (req.user.role === 'MERCHANT') {
      const card = await prisma.loyaltyCard.findUnique({
        where: { id: cardId },
        select: { merchantId: true }
      });
      
      if (card && card.merchantId === req.user.id) {
        return next();
      }
    }
    
    // Customers can only access their own enrollments
    if (req.user.role === 'CUSTOMER' && customerId !== req.user.id) {
      return next(new AuthorizationError('Access denied'));
    }
    
    // Check if customer is enrolled in the card
    const enrollment = await prisma.cardEnrollment.findUnique({
      where: {
        customerId_loyaltyCardId: {
          customerId: customerId,
          loyaltyCardId: cardId
        }
      }
    });
    
    if (!enrollment) {
      return next(new AuthorizationError('Not enrolled in this loyalty program'));
    }
    
    next();
  } catch (error) {
    next(error);
  }
};

// Rate limiting for authentication attempts
const authRateLimit = (maxAttempts = 5, windowMs = 15 * 60 * 1000) => {
  const attempts = new Map();
  
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    
    // Clean old attempts
    if (attempts.has(key)) {
      const userAttempts = attempts.get(key).filter(attempt => now - attempt < windowMs);
      attempts.set(key, userAttempts);
    }
    
    const currentAttempts = attempts.get(key) || [];
    
    if (currentAttempts.length >= maxAttempts) {
      logger.logSecurity('auth_rate_limit_exceeded', 'high', {
        ip: req.ip,
        attempts: currentAttempts.length,
        endpoint: req.originalUrl
      });
      
      return next(new AuthenticationError('Too many authentication attempts. Please try again later.'));
    }
    
    // Add current attempt on failed authentication
    const originalNext = next;
    next = (error) => {
      if (error && error instanceof AuthenticationError) {
        currentAttempts.push(now);
        attempts.set(key, currentAttempts);
      }
      originalNext(error);
    };
    
    next();
  };
};

// Middleware to check email verification
const requireEmailVerification = (req, res, next) => {
  if (!req.user) {
    return next(new AuthenticationError('Authentication required'));
  }
  
  if (!req.user.isEmailVerified) {
    return next(new AuthenticationError('Email verification required'));
  }
  
  next();
};

// Middleware to check merchant verification
const requireMerchantVerification = (req, res, next) => {
  if (!req.user) {
    return next(new AuthenticationError('Authentication required'));
  }
  
  if (req.user.role !== 'MERCHANT') {
    return next(new AuthorizationError('Merchant access required'));
  }
  
  if (!req.user.merchantProfile?.isVerified) {
    return next(new AuthorizationError('Merchant verification required'));
  }
  
  next();
};

module.exports = {
  authenticate,
  optionalAuth,
  authorize,
  authorizeOwnerOrAdmin,
  authorizeMerchantCard,
  authorizeCardEnrollment,
  authRateLimit,
  requireEmailVerification,
  requireMerchantVerification
};