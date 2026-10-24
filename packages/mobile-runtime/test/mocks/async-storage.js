/* global jest, module */

const values = new Map();

module.exports = {
  __esModule: true,
  default: {
    clear: jest.fn(async () => values.clear()),
    getItem: jest.fn(async (key) => values.get(key) ?? null),
    removeItem: jest.fn(async (key) => values.delete(key)),
    setItem: jest.fn(async (key, value) => values.set(key, value)),
  },
};
