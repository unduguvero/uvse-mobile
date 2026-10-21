/* global module */
module.exports = {
  preset: "@react-native/jest-preset",
  testMatch: ["**/*.test.ts", "**/*.test.tsx"],
  transformIgnorePatterns: [
    "node_modules/.pnpm/(?!(react-native|@react-native\\+|@react-native-community\\+|expo|@expo\\+)[^/]+/)",
    "node_modules/(?!\\.pnpm|((jest-)?react-native|@react-native(-community)?|expo|@expo)/)",
  ],
};
