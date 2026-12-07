/* global jest, module */

module.exports = {
  authenticateAsync: jest.fn(async () => ({
    success: false,
    error: "not_available",
  })),
  hasHardwareAsync: jest.fn(async () => false),
  isEnrolledAsync: jest.fn(async () => false),
};
