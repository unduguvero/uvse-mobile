/* global module */
module.exports = {
  preset: "@react-native/jest-preset",
  testMatch: ["**/*.test.ts", "**/*.test.tsx"],
  moduleNameMapper: {
    "^expo-crypto$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/expo-crypto.js",
    "^@uvse/nativekit/components/(buttons|data-display|feedback|inputs|layouts|navigation|overlays|people)$":
      "<rootDir>/../client/tests/mocks/nativekit-components.tsx",
    "^@uvse/nativekit/providers$":
      "<rootDir>/../client/tests/mocks/nativekit-components.tsx",
    "^@uvse/nativekit/components/motion$":
      "<rootDir>/../client/tests/mocks/nativekit-components.tsx",
    "^@uvse/nativekit-charts$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/nativekit-optional.tsx",
    "^@uvse/nativekit-patterns$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/nativekit-optional.tsx",
    "^@uvse/nativekit-brand-uvse$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/nativekit-optional.tsx",
    "^@uvse/nativekit-icons$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/nativekit-optional.tsx",
    "^lucide-react-native$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/lucide-react-native.js",
    "\\.svg$": "<rootDir>/../../packages/mobile-runtime/test/mocks/svg.js",
    "\\.ttf$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/font-asset.js",
    "^@react-native-async-storage/async-storage$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/async-storage.js",
    "^@expo/vector-icons$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/vector-icons.js",
    "^expo-linear-gradient$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/linear-gradient.js",
    "^react-native-safe-area-context$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/safe-area-context.js",
    "^expo-notifications$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/expo-notifications.js",
    "^expo-clipboard$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/expo-clipboard.js",
    "^expo-file-system$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/expo-file-system.js",
    "^expo-secure-store$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/expo-secure-store.js",
    "^expo-local-authentication$":
      "<rootDir>/../../packages/mobile-runtime/test/mocks/expo-local-authentication.js",
  },
  transformIgnorePatterns: [
    "node_modules/.pnpm/(?!(react-native|@react-native\\+|@react-native-community\\+|expo|@expo\\+|marked)[^/]+/)",
    "node_modules/(?!\\.pnpm|((jest-)?react-native|@react-native(-community)?|expo|@expo|marked)/)",
  ],
};
