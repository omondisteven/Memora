// packages/trpc/server.ts
export { appRouter } from "./routers/_app";
export type { AppRouter } from "./routers/_app";

// Re-export commonly used items from the main index
export {
  router,
  procedure,
  publicProcedure,
  authedProcedure,
  adminProcedure,
  createCallerFactory,
  createRateLimitMiddleware,
} from "./index";

export type { Context, AuthedContext } from "./index";
