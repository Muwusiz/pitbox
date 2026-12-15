const { getDefaultConfig } = require('expo/metro-config');

/**
 * expo-sqlite's web build loads SQLite from a `.wasm` file inside a worker, and
 * its synchronous API blocks on a `SharedArrayBuffer`. Metro has to ship the
 * wasm asset, and the dev server has to send the cross-origin headers that make
 * the page cross-origin isolated.
 *
 * See `node_modules/expo-sqlite/skills/expo-sqlite/references/web-and-config.md`.
 * The deployed web build needs the same two headers from its host.
 */
const config = getDefaultConfig(__dirname);

if (!config.resolver.assetExts.includes('wasm')) {
  config.resolver.assetExts.push('wasm');
}

const enhanceMiddleware = config.server.enhanceMiddleware;

config.server.enhanceMiddleware = (middleware, metroServer) => {
  const enhancedMiddleware = enhanceMiddleware
    ? enhanceMiddleware(middleware, metroServer)
    : middleware;

  return (req, res, next) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

    return enhancedMiddleware(req, res, next);
  };
};

module.exports = config;
