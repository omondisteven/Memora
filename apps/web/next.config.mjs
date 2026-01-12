// apps/web/next.config.mjs
import pwa from "next-pwa";

/**
 * PWA configuration
 * 
 * - Enabled in production
 * - Enabled in local dev unless explicitly disabled
 * - Disabled in CI by default
 */
const withPWA = pwa({
  dest: "public",
  register: true,
  skipWaiting: true,
  /**
   * Disable PWA ONLY when explicitly requested.
   * This allows:
   * - local dev PWA testing
   * - production installs
   * - share-target testing
   */
  disable: process.env.DISABLE_PWA === "true" || process.env.CI === "true",
  
  // ADDED: Prevent multiple GenerateSW calls
  buildExcludes: [/chunks\/.*$/, /.*\.map$/, /.*\.js\.br$/],
  dynamicStartUrl: false,
  reloadOnOnline: false,
  
  // ADDED: Disable dev logs to prevent console spam
  disableDevLogs: process.env.NODE_ENV === 'development',
  
  // ADDED: Cache only critical assets
  mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
  
  // ADDED: Optimize for development
  swSrc: process.env.NODE_ENV === 'development' ? undefined : undefined,
});

/** @type {import('next').NextConfig} */
const nextConfig = withPWA({
  output: "standalone",
  
  // ADDED: Disable unnecessary features in development
  reactStrictMode: process.env.NODE_ENV === 'production',
  swcMinify: process.env.NODE_ENV === 'production',
  
  webpack: (config, { isServer, dev }) => {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });
    
    // ADDED: Prevent multiple compilations in watch mode
    if (dev && !isServer) {
      config.watchOptions = {
        aggregateTimeout: 300,
        poll: 1000,
        ignored: /node_modules/,
      };
    }
    
    return config;
  },
  
  async headers() {
    return [
      {
        source: "/api/(.*)",
        headers: [
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
          {
            key: "Access-Control-Allow-Methods",
            value: "GET, POST, PUT, PATCH, DELETE, OPTIONS",
          },
          {
            key: "Access-Control-Allow-Headers",
            value: "Content-Type, Authorization",
          },
          {
            key: "Access-Control-Allow-Credentials",
            value: "true",
          },
        ],
      },
    ];
  },
  
  /** 
   * These are intentionally ignored because Karakeep
   * handles linting & typechecking in CI
   */
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  
  // ADDED: Better development settings
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  
  // ADDED: Explicit dev server settings
  onDemandEntries: {
    // Period (in ms) where the server will keep pages in the buffer
    maxInactiveAge: 25 * 1000,
    // Number of pages that should be kept simultaneously without being disposed
    pagesBufferLength: 2,
  },
});

export default nextConfig;