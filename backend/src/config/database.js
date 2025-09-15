const { PrismaClient } = require('@prisma/client');
const logger = require('../utils/logger');

// Prisma client instance
let prisma;

// Initialize Prisma client with configuration
const initializePrisma = () => {
  if (!prisma) {
    prisma = new PrismaClient({
      log: [
        {
          emit: 'event',
          level: 'query',
        },
        {
          emit: 'event',
          level: 'error',
        },
        {
          emit: 'event',
          level: 'info',
        },
        {
          emit: 'event',
          level: 'warn',
        },
      ],
      errorFormat: 'pretty',
    });

    // Log database queries in development
    if (process.env.NODE_ENV === 'development') {
      prisma.$on('query', (e) => {
        logger.debug(`Query: ${e.query}`);
        logger.debug(`Params: ${e.params}`);
        logger.debug(`Duration: ${e.duration}ms`);
      });
    }

    // Log database errors
    prisma.$on('error', (e) => {
      logger.error('Database error:', e);
    });

    // Log database info
    prisma.$on('info', (e) => {
      logger.info('Database info:', e.message);
    });

    // Log database warnings
    prisma.$on('warn', (e) => {
      logger.warn('Database warning:', e.message);
    });
  }

  return prisma;
};

// Connect to database
const connectDatabase = async () => {
  try {
    const client = initializePrisma();
    
    // Test the connection
    await client.$connect();
    logger.info('✅ Database connected successfully');
    
    // Run a simple query to verify connection
    await client.$queryRaw`SELECT 1`;
    logger.info('✅ Database query test successful');
    
    return client;
  } catch (error) {
    logger.error('❌ Database connection failed:', error);
    throw error;
  }
};

// Disconnect from database
const disconnectDatabase = async () => {
  try {
    if (prisma) {
      await prisma.$disconnect();
      logger.info('✅ Database disconnected successfully');
    }
  } catch (error) {
    logger.error('❌ Database disconnection failed:', error);
    throw error;
  }
};

// Get Prisma client instance
const getPrismaClient = () => {
  if (!prisma) {
    return initializePrisma();
  }
  return prisma;
};

// Database health check
const checkDatabaseHealth = async () => {
  try {
    const client = getPrismaClient();
    const startTime = Date.now();
    
    // Simple query to check database responsiveness
    await client.$queryRaw`SELECT 1 as health_check`;
    
    const responseTime = Date.now() - startTime;
    
    return {
      status: 'healthy',
      responseTime: `${responseTime}ms`,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    logger.error('Database health check failed:', error);
    return {
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
};

// Transaction wrapper for complex operations
const executeTransaction = async (operations) => {
  const client = getPrismaClient();
  
  try {
    const result = await client.$transaction(operations, {
      maxWait: 5000, // 5 seconds
      timeout: 10000, // 10 seconds
    });
    
    return result;
  } catch (error) {
    logger.error('Transaction failed:', error);
    throw error;
  }
};

// Batch operations for better performance
const executeBatch = async (operations) => {
  const client = getPrismaClient();
  
  try {
    const results = await Promise.all(operations.map(op => op(client)));
    return results;
  } catch (error) {
    logger.error('Batch operation failed:', error);
    throw error;
  }
};

// Database migration status check
const checkMigrationStatus = async () => {
  try {
    const client = getPrismaClient();
    
    // Check if _prisma_migrations table exists
    const migrations = await client.$queryRaw`
      SELECT * FROM _prisma_migrations 
      ORDER BY finished_at DESC 
      LIMIT 5
    `;
    
    return {
      status: 'up-to-date',
      recentMigrations: migrations,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    logger.warn('Migration status check failed:', error.message);
    return {
      status: 'unknown',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
};

// Graceful shutdown handler
const handleShutdown = async () => {
  logger.info('Shutting down database connections...');
  await disconnectDatabase();
};

// Register shutdown handlers
process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);
process.on('beforeExit', handleShutdown);

module.exports = {
  connectDatabase,
  disconnectDatabase,
  getPrismaClient,
  checkDatabaseHealth,
  executeTransaction,
  executeBatch,
  checkMigrationStatus,
  handleShutdown
};