/* global jest, module */

module.exports = {
  Directory: {
    pickDirectoryAsync: jest.fn(async () => {
      throw new Error("Choose a destination in a native device test.");
    }),
  },
};
