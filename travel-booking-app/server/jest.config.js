module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>"],
  testMatch: [
    "**/__tests__/**/*.test.js",
  ],
  // Increase timeout for async tests
  testTimeout: 10000,
  // Clear mocks between tests
  clearMocks: true,
  // Display individual test names
  verbose: true,
};
