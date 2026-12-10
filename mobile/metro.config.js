// Metro: aplikacja korzysta z logiki kodów i kłódki z ../src/lib (codes.ts, lock.ts),
// tej samej co serwer Next.js i kłódka w przeglądarce. Nic nie kopiujemy.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const sharedLib = path.resolve(__dirname, "../src/lib");

config.watchFolders = [sharedLib];

// Paczki importowane przez pliki z ../src/lib (np. @noble/hashes) bierzemy z mobile/node_modules.
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolve ?? context.resolveRequest;
  if (context.originModulePath.startsWith(sharedLib) && !moduleName.startsWith(".")) {
    return resolve(
      { ...context, originModulePath: path.join(__dirname, "package.json") },
      moduleName,
      platform,
    );
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
