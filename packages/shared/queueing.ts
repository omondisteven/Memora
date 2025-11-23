// packages\shared\queueing.ts
import { ZodType } from "zod";

import { PluginManager, PluginType } from "./plugins";

// ---------------------------------------------------------------------------
// Enqueue options
// ---------------------------------------------------------------------------
export interface EnqueueOptions {
  idempotencyKey?: string;
  priority?: number;
  delayMs?: number;
}

// ---------------------------------------------------------------------------
// Queue configuration
// ---------------------------------------------------------------------------
export interface QueueOptions {
  defaultJobArgs: {
    numRetries: number;
  };
  keepFailedJobs: boolean;
}

// ---------------------------------------------------------------------------
// Job types
// ---------------------------------------------------------------------------
export interface DequeuedJob<T> {
  id: string;
  data: T;
  priority: number;
  runNumber: number;
  abortSignal: AbortSignal;
}

export interface DequeuedJobError<T> {
  id: string;
  data?: T;
  priority: number;
  error: Error;
  runNumber: number;
  numRetriesLeft: number;
}

// ---------------------------------------------------------------------------
// Runner functions
// Liteque only supports void-returning runners
// ---------------------------------------------------------------------------
// In packages/shared/queueing.ts - update RunnerFuncs to support R
export interface RunnerFuncs<T, R = void> {
  // Add R generic parameter
  run: (job: DequeuedJob<T>) => Promise<R>; // Return Promise<R>
  onComplete?: (job: DequeuedJob<T>, result: R) => Promise<void>;
  onError?: (job: DequeuedJobError<T>) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Runner options
// ---------------------------------------------------------------------------
export interface RunnerOptions<T> {
  pollIntervalMs?: number;
  timeoutSecs: number;
  concurrency: number;
  validator?: ZodType<T>;
}

// ---------------------------------------------------------------------------
// Queue interface
// ---------------------------------------------------------------------------
export interface Queue<T> {
  opts: QueueOptions;
  name(): string;

  enqueue(payload: T, options?: EnqueueOptions): Promise<string | undefined>;

  stats(): Promise<{
    pending: number;
    pending_retry: number;
    running: number;
    failed: number;
  }>;

  cancelAllNonRunning?(): Promise<number>;
}

// ---------------------------------------------------------------------------
// Runner interface
// ---------------------------------------------------------------------------
export interface Runner<_T> {
  run(): Promise<void>;
  stop(): void;
  runUntilEmpty?(): Promise<void>;
}

// ---------------------------------------------------------------------------
// QueueClient interface
// IMPORTANT: R removed — Liteque always returns void
// ---------------------------------------------------------------------------
export interface QueueClient {
  prepare(): Promise<void>;
  start(): Promise<void>;

  createQueue<T>(name: string, options: QueueOptions): Queue<T>;

  createRunner<T, R = void>( // This should already be correct
    queue: Queue<T>,
    funcs: RunnerFuncs<T, R>,
    opts: RunnerOptions<T>,
  ): Runner<T>;

  shutdown?(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Queue client loader
// ---------------------------------------------------------------------------
export async function getQueueClient(): Promise<QueueClient> {
  const client = await PluginManager.getClient(PluginType.Queue);
  if (!client) {
    throw new Error("Failed to get queue client");
  }
  return client;
}
