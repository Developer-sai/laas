module.exports = {
  // Test environment
  testEnvironment: 'node',
  
  // Setup files
  setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
  
  // Test file patterns
  testMatch: [
    '<rootDir>/src/tests/**/*.test.js',
    '<rootDir>/src/**/__tests__/**/*.js',
    '<rootDir>/src/**/*.test.js'
  ],
  
  // Coverage configuration
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: [
    'text',
    'lcov',
    'html',
    'json-summary'
  ],
  
  // Files to collect coverage from
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/tests/**',
    '!src/**/*.test.js',
    '!src/server.js',
    '!src/config/**',
    '!coverage/**',
    '!node_modules/**'
  ],
  
  // Coverage thresholds
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    },
    './src/services/': {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    },
    './src/routes/': {
      branches: 75,
      functions: 75,
      lines: 75,
      statements: 75
    }
  },
  
  // Module paths
  roots: ['<rootDir>/src'],
  
  // Transform files
  transform: {
    '^.+\\.js$': 'babel-jest'
  },
  
  // Module file extensions
  moduleFileExtensions: ['js', 'json'],
  
  // Test timeout
  testTimeout: 30000,
  
  // Verbose output
  verbose: true,
  
  // Clear mocks between tests
  clearMocks: true,
  
  // Restore mocks after each test
  restoreMocks: true,
  
  // Reset modules between tests
  resetModules: true,
  
  // Global variables available in tests
  globals: {
    'process.env.NODE_ENV': 'test'
  },
  
  // Module name mapping for absolute imports
  moduleNameMapping: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@config/(.*)$': '<rootDir>/src/config/$1',
    '^@services/(.*)$': '<rootDir>/src/services/$1',
    '^@routes/(.*)$': '<rootDir>/src/routes/$1',
    '^@middleware/(.*)$': '<rootDir>/src/middleware/$1',
    '^@utils/(.*)$': '<rootDir>/src/utils/$1',
    '^@tests/(.*)$': '<rootDir>/src/tests/$1'
  },
  
  // Ignore patterns
  testPathIgnorePatterns: [
    '/node_modules/',
    '/coverage/',
    '/dist/',
    '/build/'
  ],
  
  // Watch ignore patterns
  watchPathIgnorePatterns: [
    '/node_modules/',
    '/coverage/',
    '/dist/',
    '/build/'
  ],
  
  // Error handling
  errorOnDeprecated: true,
  
  // Detect open handles
  detectOpenHandles: true,
  
  // Force exit after tests complete
  forceExit: true,
  
  // Maximum worker processes
  maxWorkers: '50%',
  
  // Test result processor
  testResultsProcessor: undefined,
  
  // Custom reporters
  reporters: [
    'default',
    [
      'jest-junit',
      {
        outputDirectory: './coverage',
        outputName: 'junit.xml',
        classNameTemplate: '{classname}',
        titleTemplate: '{title}',
        ancestorSeparator: ' › ',
        usePathForSuiteName: true
      }
    ]
  ],
  
  // Snapshot serializers
  snapshotSerializers: [],
  
  // Custom test environment options
  testEnvironmentOptions: {
    url: 'http://localhost:3000'
  },
  
  // Module directories
  moduleDirectories: [
    'node_modules',
    '<rootDir>/src'
  ],
  
  // Setup files (run before setupFilesAfterEnv)
  setupFiles: [],
  
  // Transform ignore patterns
  transformIgnorePatterns: [
    '/node_modules/(?!(some-es6-module)/)',
  ],
  
  // Bail configuration - stop after first test failure
  bail: false,
  
  // Cache directory
  cacheDirectory: '<rootDir>/.jest-cache',
  
  // Notify mode
  notify: false,
  
  // Notify mode configuration
  notifyMode: 'failure-change',
  
  // Preset
  preset: undefined,
  
  // Project configuration for monorepos
  projects: undefined,
  
  // Runner
  runner: 'jest-runner',
  
  // Test name pattern
  testNamePattern: undefined,
  
  // Test regex
  testRegex: undefined,
  
  // Unmocked module path patterns
  unmockedModulePathPatterns: undefined,
  
  // Update snapshot
  updateSnapshot: false,
  
  // Use stderr
  useStderr: false,
  
  // Watch mode
  watch: false,
  
  // Watch all
  watchAll: false,
  
  // Watch plugins
  watchPlugins: [
    'jest-watch-typeahead/filename',
    'jest-watch-typeahead/testname'
  ],
  
  // Global setup
  globalSetup: undefined,
  
  // Global teardown
  globalTeardown: undefined,
  
  // Dependency extractor
  dependencyExtractor: undefined,
  
  // Haste configuration
  haste: {
    computeSha1: false,
    throwOnModuleCollision: false
  },
  
  // Max concurrent tests
  maxConcurrency: 5,
  
  // Platform
  platform: undefined,
  
  // Pretty format
  prettierPath: 'prettier',
  
  // Resolver
  resolver: undefined,
  
  // Slow test threshold
  slowTestThreshold: 5,
  
  // Test location in results
  testLocationInResults: false,
  
  // Timing
  logHeapUsage: false,
  
  // Custom environment variables for tests
  testEnvironmentOptions: {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-key-for-testing-only',
    JWT_REFRESH_SECRET: 'test-refresh-secret-key-for-testing-only',
    DATABASE_URL: 'postgresql://test:test@localhost:5432/laas_test',
    REDIS_URL: 'redis://localhost:6379/1'
  }
};