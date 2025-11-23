// packages/plugins/queue-liteque/src/index.ts
import fs from "node:fs";
import path from "path";
import {
  buildDBClient,
  DequeuedJobError,
  SqliteQueue as LQ,
  Runner as LQRunner,
  migrateDB,
} from "liteque";

import type { PluginProvider } from "@karakeep/shared/plugins";
import type {
  DequeuedJob,
  EnqueueOptions,
  Queue,
  QueueClient,
  QueueOptions,
  Runner,
  RunnerFuncs,
  RunnerOptions,
} from "@karakeep/shared/queueing";

// Import the unified database path - this should be safe
import { dbPath as unifiedDBPath } from "../../../db/drizzle";

// --------------------
// LitequeQueueWrapper
// --------------------
class LitequeQueueWrapper<T> implements Queue<T> {
  opts: QueueOptions;

  constructor(
    private readonly _name: string,
    private readonly lq: LQ<T>,
    opts: QueueOptions,
  ) {
    this.opts = opts;
  }

  name() {
    return this._name;
  }

  async enqueue(payload: T, options?: EnqueueOptions) {
    const job = await this.lq.enqueue(payload, options);
    return job ? String(job.id) : undefined;
  }

  async stats() {
    const s = await this.lq.stats();
    return {
      pending: s.pending ?? 0,
      pending_retry: s.pending_retry ?? 0,
      running: s.running ?? 0,
      failed: s.failed ?? 0,
    };
  }

  async cancelAllNonRunning() {
    return this.lq.cancelAllNonRunning();
  }

  get _impl() {
    return this.lq;
  }
}

// --------------------
// LitequeQueueClient (server-safe, lazy-loaded)
// --------------------
export class LitequeQueueClient implements QueueClient {
  private _db: ReturnType<typeof buildDBClient> | null = null;
  private queues = new Map<string, LitequeQueueWrapper<unknown>>();

  constructor() {
    if (typeof window !== "undefined") {
      throw new Error(
        "LitequeQueueClient can only be instantiated on the server",
      );
    }
  }

  // Lazy-load DB using the unified database path
  private get db(): ReturnType<typeof buildDBClient> {
    if (!this._db) {
      // Use the unified database path but replace with queue.db
      const queueDbPath = unifiedDBPath.replace("db.db", "queue.db");
      const dir = path.dirname(queueDbPath);

      if (!fs.existsSync(dir)) {
        console.log("📁 Creating Liteque queue directory:", dir);
        fs.mkdirSync(dir, { recursive: true });
      }

      console.log("📦 Using Liteque queue DB:", queueDbPath);
      this._db = buildDBClient(queueDbPath, {
        walEnabled: true, // Default to true for better performance
      });

      migrateDB(this._db);
    }
    return this._db;
  }

  async prepare(): Promise<void> {
    // Intentionally empty - plugin initialization would go here if needed
  }

  async start(): Promise<void> {
    // Intentionally empty - plugin startup logic would go here if needed
  }

  async shutdown(): Promise<void> {
    // Intentionally empty - plugin cleanup logic would go here if needed
  }

  createQueue<T>(name: string, options: QueueOptions): Queue<T> {
    if (this.queues.has(name)) {
      throw new Error(`Queue ${name} already exists`);
    }

    const lq = new LQ<T>(name, this.db, {
      defaultJobArgs: { numRetries: options.defaultJobArgs.numRetries },
      keepFailedJobs: options.keepFailedJobs,
    });

    const wrapper = new LitequeQueueWrapper<T>(name, lq, options);
    this.queues.set(name, wrapper);
    return wrapper;
  }

  createRunner<T, R = void>(
    queue: Queue<T>,
    funcs: RunnerFuncs<T, R>, // Use R instead of void
    opts: RunnerOptions<T>,
  ): Runner<T> {
    const wrapper = this.queues.get(queue.name());
    if (!wrapper) throw new Error(`Queue ${queue.name()} not found`);

    // Create a handler that adapts between our types and Liteque's types
    const handler: RunnerFuncs<T, void> = {
      async run(job: DequeuedJob<T>): Promise<void> {
        // Call the original function and ignore the result since Liteque expects void
        await funcs.run(job);
      },

      async onError(job: DequeuedJobError<T>): Promise<void> {
        if (!funcs.onError) return;

        // Create a proper error job with all required properties
        const errJob: DequeuedJobError<T> = {
          ...job,
          priority: job.priority ?? 0,
          runNumber: job.runNumber ?? 0,
          id: job.id,
          error: job.error ?? new Error("Unknown error"),
          numRetriesLeft: job.numRetriesLeft ?? 0,
        };

        await funcs.onError(errJob);
      },

      async onComplete(job: DequeuedJob<T>, _result: void): Promise<void> {
        if (!funcs.onComplete) return;

        // Since Liteque passes void, we need to handle the case where R might not be void
        // We'll call onComplete but pass undefined as the result
        // This is a type-safe cast since we're adapting from void to R
        await funcs.onComplete(job, undefined as unknown as R);
      },
    };

    const runner = new LQRunner<T>(wrapper._impl, handler, {
      pollIntervalMs: opts.pollIntervalMs ?? 1000,
      timeoutSecs: opts.timeoutSecs,
      concurrency: opts.concurrency,
      validator: opts.validator,
    });

    return {
      run: () => runner.run(),
      stop: () => runner.stop(),
      runUntilEmpty: () => runner.runUntilEmpty(),
    };
  }
}

// --------------------
// Provider (Lazy-loaded to avoid server config issues)
// --------------------
export class LitequeQueueProvider implements PluginProvider<QueueClient> {
  private client: LitequeQueueClient | null = null;

  async getClient() {
    // Only create the client when actually needed (on server)
    if (!this.client && typeof window === "undefined") {
      this.client = new LitequeQueueClient();
    }
    return this.client;
  }
}
