const logger = require('../utils/logger');

// Custom error class for application-specific errors
class AppError extends Error {
  constructor(message, statusCode, code = null, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();

    Error.captureStackTrace(this, this.constructor);
  }
}

// Validation error class
class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

// Authentication error class
class AuthenticationError extends AppError {
  constructor(message = 'Authentication failed') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

// Authorization error class
class AuthorizationError extends AppError {
  constructor(message = 'Access denied') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

// Not found error class
class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND_ERROR');
  }
}

// Conflict error class
class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT_ERROR');
  }
}

// Rate limit error class
class RateLimitError extends AppError {
  constructor(message = 'Too many requests') {
    super(message, 429, 'RATE_LIMIT_ERROR');
  }
}

// Database error handler
const handleDatabaseError = (error) => {
  // Prisma specific errors
  if (error.code) {
    switch (error.code) {
      case 'P2002':
        // Unique constraint violation
        const field = error.meta?.target?.[0] || 'field';
        return new ConflictError(`${field} already exists`);
      
      case 'P2025':
        // Record not found
        return new NotFoundError('Record not found');
      
      case 'P2003':
        // Foreign key constraint violation
        return new ValidationError('Invalid reference to related record');
      
      case 'P2014':
        // Required relation violation
        return new ValidationError('Required relation is missing');
      
      case 'P2021':
        // Table does not exist
        return new AppError('Database table not found', 500, 'DATABASE_ERROR');
      
      case 'P2022':
        // Column does not exist
        return new AppError('Database column not found', 500, 'DATABASE_ERROR');
      
      default:
        logger.error('Unhandled Prisma error:', { code: error.code, message: error.message });
        return new AppError('Database operation failed', 500, 'DATABASE_ERROR');
    }
  }
  
  // Generic database errors
  if (error.name === 'SequelizeValidationError' || error.name === 'ValidationError') {
    const messages = error.errors?.map(err => err.message) || [error.message];
    return new ValidationError('Validation failed', messages);
  }
  
  return new AppError('Database error occurred', 500, 'DATABASE_ERROR');
};

// JWT error handler
const handleJWTError = (error) => {
  if (error.name === 'JsonWebTokenError') {
    return new AuthenticationError('Invalid token');
  }
  
  if (error.name === 'TokenExpiredError') {
    return new AuthenticationError('Token expired');
  }
  
  if (error.name === 'NotBeforeError') {
    return new AuthenticationError('Token not active');
  }
  
  return new AuthenticationError('Token verification failed');
};

// Validation error handler (for express-validator, joi, etc.)
const handleValidationError = (error) => {
  if (error.isJoi) {
    // Joi validation error
    const messages = error.details.map(detail => detail.message);
    return new ValidationError('Validation failed', messages);
  }
  
  if (error.array && typeof error.array === 'function') {
    // Express-validator error
    const messages = error.array().map(err => `${err.param}: ${err.msg}`);
    return new ValidationError('Validation failed', messages);
  }
  
  return new ValidationError(error.message);
};

// Send error response in development
const sendErrorDev = (err, res) => {
  res.status(err.statusCode).json({
    status: err.status,
    error: err,
    message: err.message,
    code: err.code,
    details: err.details,
    stack: err.stack,
    timestamp: err.timestamp || new Date().toISOString()
  });
};

// Send error response in production
const sendErrorProd = (err, res) => {
  // Operational, trusted error: send message to client
  if (err.isOperational) {
    const response = {
      status: err.status,
      message: err.message,
      code: err.code,
      timestamp: err.timestamp || new Date().toISOString()
    };
    
    // Include details for validation errors
    if (err.code === 'VALIDATION_ERROR' && err.details) {
      response.details = err.details;
    }
    
    res.status(err.statusCode).json(response);
  } else {
    // Programming or other unknown error: don't leak error details
    logger.error('Unknown error:', err);
    
    res.status(500).json({
      status: 'error',
      message: 'Something went wrong!',
      code: 'INTERNAL_SERVER_ERROR',
      timestamp: new Date().toISOString()
    });
  }
};

// Global error handling middleware
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  error.statusCode = err.statusCode || 500;
  error.status = err.status || 'error';

  // Log error with context
  const errorContext = {
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id,
    body: req.method !== 'GET' ? req.body : undefined,
    params: req.params,
    query: req.query
  };

  logger.logError(error, errorContext);

  // Handle specific error types
  if (error.code && error.code.startsWith('P')) {
    error = handleDatabaseError(error);
  } else if (error.name && error.name.includes('JWT')) {
    error = handleJWTError(error);
  } else if (error.isJoi || (error.array && typeof error.array === 'function')) {
    error = handleValidationError(error);
  } else if (error.name === 'CastError') {
    error = new ValidationError('Invalid ID format');
  } else if (error.code === 11000) {
    // MongoDB duplicate key error
    const field = Object.keys(error.keyValue)[0];
    error = new ConflictError(`${field} already exists`);
  } else if (error.name === 'MulterError') {
    // File upload errors
    if (error.code === 'LIMIT_FILE_SIZE') {
      error = new ValidationError('File too large');
    } else if (error.code === 'LIMIT_FILE_COUNT') {
      error = new ValidationError('Too many files');
    } else {
      error = new ValidationError('File upload error');
    }
  }

  // Send error response
  if (process.env.NODE_ENV === 'development') {
    sendErrorDev(error, res);
  } else {
    sendErrorProd(error, res);
  }
};

// 404 handler middleware
const notFound = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl} not found`);
  next(error);
};

// Async error wrapper
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Validation middleware wrapper
const validateRequest = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error } = schema.validate(req[property], { abortEarly: false });
    if (error) {
      return next(new ValidationError('Validation failed', error.details.map(d => d.message)));
    }
    next();
  };
};

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  errorHandler,
  notFound,
  asyncHandler,
  validateRequest
};