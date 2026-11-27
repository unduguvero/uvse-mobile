/* global __dirname, module, require */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getDefaultConfig } = require("expo/metro-config");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { join } = require("node:path");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { withNativewind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);
config.cacheStores = (MetroCache) => [
  new MetroCache.FileStore({ root: join(__dirname, ".metro-cache") }),
];
config.transformer.babelTransformerPath =
  require.resolve("react-native-svg-transformer/expo");
config.resolver.assetExts = config.resolver.assetExts.filter(
  (extension) => extension !== "svg",
);
config.resolver.sourceExts = [...config.resolver.sourceExts, "svg"];

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const isReactNativeCss =
    moduleName === "react-native-css" ||
    moduleName.startsWith("react-native-css/");
  const resolverContext = isReactNativeCss
    ? { ...context, originModulePath: `${__dirname}/package.json` }
    : context;

  return (resolveRequest ?? context.resolveRequest)(
    resolverContext,
    moduleName,
    platform,
  );
};

module.exports = withNativewind(config);
