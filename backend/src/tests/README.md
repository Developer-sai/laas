# Backend Testing Guide

This directory contains comprehensive tests for the LaaS (Loyalty as a Service) backend API.

## Test Structure

```
src/tests/
├── setup.js                 # Global test setup and utilities
├── auth.test.js             # Authentication routes and service tests
├── loyaltyCard.test.js      # Loyalty card management tests
├── transaction.test.js      # Transaction processing tests
├── qrCode.test.js          # QR code generation and scanning tests
├── user.test.js            # User management tests
├── notification.test.js    # Notification system tests
└── README.md               # This file
```

## Running Tests

### Basic Commands

```bash
# Run all tests
npm test

# Run tests in watch mode (for development)
npm run test:watch

# Run tests with coverage report
npm run test:coverage

# Run tests for CI/CD (no watch, with coverage)
npm run test:ci
```

### Specific Test Suites

```bash
# Run authentication tests
npm run test:auth

# Run loyalty card tests
npm run test:loyalty

# Run transaction tests
npm run test:transaction

# Run QR code tests
npm run test:qr

# Run user management tests
npm run test:user

# Run notification tests
npm run test:notification
```

### Debug Mode

```bash
# Run tests in debug mode (for troubleshooting)
npm run test:debug
```

## Test Categories

### Unit Tests
- Service layer functions
- Utility functions
- Data validation
- Business logic

### Integration Tests
- API endpoints
- Database operations
- External service interactions
- End-to-end workflows

## Test Environment Setup

### Prerequisites

1. **Test Database**: Set up a separate PostgreSQL database for testing
   ```bash
   # Create test database
   createdb laas_test
   
   # Run migrations for test database
   npm run db:test:setup
   ```

2. **Environment Variables**: Create a `.env.test` file with test-specific configurations
   ```env
   NODE_ENV=test
   DATABASE_URL=postgresql://username:password@localhost:5432/laas_test
   JWT_SECRET=test-jwt-secret-key-for-testing-only
   JWT_REFRESH_SECRET=test-refresh-secret-key-for-testing-only
   REDIS_URL=redis://localhost:6379/1
   EMAIL_SERVICE=test
   ```

3. **Redis**: Ensure Redis is running for caching tests
   ```bash
   # Start Redis server
   redis-server
   ```

## Test Utilities

The `setup.js` file provides numerous utilities for testing:

### Mock Data Generators

```javascript
// Create mock user
const mockUser = createMockUser({
  role: 'MERCHANT',
  email: 'merchant@example.com'
});

// Create mock loyalty card
const mockCard = createMockLoyaltyCard({
  type: 'STAMPS',
  title: 'Coffee Loyalty Card'
});

// Create mock transaction
const mockTransaction = createMockTransaction({
  amount: 15.50,
  pointsEarned: 15
});
```

### Custom Matchers

```javascript
// Validate email format
expect('user@example.com').toBeValidEmail();

// Validate phone number format
expect('+1234567890').toBeValidPhoneNumber();

// Check if value is within range
expect(75).toBeWithinRange(50, 100);

// Validate JWT structure
expect(token).toHaveValidJWTStructure();
```

### Async Utilities

```javascript
// Wait for a specific duration
await waitFor(1000); // Wait 1 second

// Wait for a condition to be true
await waitForCondition(() => someAsyncOperation(), 5000);

// Measure execution time
const { result, executionTime } = await measureExecutionTime(async () => {
  return await someExpensiveOperation();
});
```

## Writing New Tests

### Test File Structure

```javascript
const request = require('supertest');
const app = require('../server');
const { prisma } = require('../config/database');

// Mock dependencies
jest.mock('../config/database');
jest.mock('../services/someService');

describe('Feature Name', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Specific Functionality', () => {
    it('should handle success case', async () => {
      // Arrange
      const mockData = createMockUser();
      prisma.user.findUnique.mockResolvedValue(mockData);

      // Act
      const response = await request(app)
        .get('/api/endpoint')
        .set('Authorization', 'Bearer token')
        .expect(200);

      // Assert
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    it('should handle error case', async () => {
      // Test error scenarios
    });
  });
});
```

### Best Practices

1. **Descriptive Test Names**: Use clear, descriptive names that explain what the test does
   ```javascript
   // Good
   it('should return 400 when email format is invalid')
   
   // Bad
   it('should fail')
   ```

2. **Arrange-Act-Assert Pattern**: Structure tests clearly
   ```javascript
   it('should create user successfully', async () => {
     // Arrange
     const userData = { email: 'test@example.com', password: 'password123' };
     
     // Act
     const response = await request(app).post('/api/auth/register').send(userData);
     
     // Assert
     expect(response.status).toBe(201);
     expect(response.body.data.user.email).toBe(userData.email);
   });
   ```

3. **Mock External Dependencies**: Always mock external services and databases
   ```javascript
   jest.mock('../services/emailService');
   jest.mock('../config/database');
   ```

4. **Test Edge Cases**: Include tests for error conditions and edge cases
   ```javascript
   it('should handle database connection failure');
   it('should validate input parameters');
   it('should handle rate limiting');
   ```

5. **Clean Up**: Ensure tests don't affect each other
   ```javascript
   beforeEach(() => {
     jest.clearAllMocks();
   });
   
   afterEach(() => {
     jest.restoreAllMocks();
   });
   ```

## Coverage Requirements

- **Global Coverage**: Minimum 70% for branches, functions, lines, and statements
- **Services**: Minimum 80% coverage (business logic is critical)
- **Routes**: Minimum 75% coverage (API endpoints are important)

### Viewing Coverage Reports

```bash
# Generate and view HTML coverage report
npm run test:coverage
open coverage/lcov-report/index.html
```

## Continuous Integration

Tests are configured to run in CI/CD pipelines:

```bash
# CI-optimized test command
npm run test:ci
```

This command:
- Runs all tests once (no watch mode)
- Generates coverage reports
- Outputs results in CI-friendly format
- Fails if coverage thresholds aren't met

## Debugging Tests

### Common Issues

1. **Async/Await Problems**: Ensure all async operations are properly awaited
2. **Mock Issues**: Verify mocks are set up correctly and cleared between tests
3. **Database State**: Ensure test database is clean and migrations are up to date
4. **Environment Variables**: Check that test environment variables are set correctly

### Debug Commands

```bash
# Run specific test file with verbose output
npm test -- --verbose src/tests/auth.test.js

# Run tests matching a pattern
npm test -- --testNamePattern="should login"

# Run tests in debug mode
npm run test:debug
```

### Logging in Tests

```javascript
// Enable verbose logging for debugging
process.env.VERBOSE_TESTS = 'true';

// Use console.log in tests (will be visible with VERBOSE_TESTS)
console.log('Debug info:', someVariable);
```

## Performance Testing

The test suite includes utilities for performance testing:

```javascript
it('should process transactions efficiently', async () => {
  const { result, executionTime } = await measureExecutionTime(async () => {
    return await processLargeTransaction();
  });
  
  expect(executionTime).toBeLessThan(1000); // Should complete in under 1 second
  expect(result).toBeDefined();
});
```

## Memory Testing

```javascript
it('should not cause memory leaks', async () => {
  const initialMemory = getMemoryUsage();
  
  // Perform memory-intensive operation
  await performManyOperations();
  
  const finalMemory = getMemoryUsage();
  const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;
  
  expect(memoryIncrease).toBeLessThan(50); // Less than 50MB increase
});
```

## Contributing

When adding new features:

1. **Write Tests First**: Follow TDD principles when possible
2. **Maintain Coverage**: Ensure new code meets coverage requirements
3. **Update Documentation**: Update this README if adding new test utilities
4. **Run Full Suite**: Always run the complete test suite before committing

```bash
# Before committing
npm run test:ci
npm run lint:fix
npm run format
```

## Troubleshooting

### Common Error Messages

- **"Cannot find module"**: Check that all dependencies are installed
- **"Database connection failed"**: Ensure test database is running and accessible
- **"JWT malformed"**: Check that JWT secrets are set in test environment
- **"Redis connection failed"**: Ensure Redis server is running

### Getting Help

1. Check the test output for specific error messages
2. Review the mock setup in failing tests
3. Ensure all environment variables are set correctly
4. Check that the test database is properly configured
5. Verify that external services (Redis, etc.) are running

For more detailed debugging, use the debug mode:

```bash
npm run test:debug -- --testNamePattern="failing test name"
```