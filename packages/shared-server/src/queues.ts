// packages\shared-server\src\queues.ts
import { z } from "zod";

import {
  EnqueueOptions,
  getQueueClient,
  Queue,
} from "@karakeep/shared/queueing";
import { zRuleEngineEventSchema } from "@karakeep/shared/types/rules";

import { loadAllPlugins } from ".";

// Load plugins first
await loadAllPlugins();

// Initialize the queue client
const QUEUE_CLIENT = await getQueueClient();

// ---------------------------------------------------------------------------
// Run DB migrations
// ---------------------------------------------------------------------------
export function runQueueDBMigrations() {
  // No `init` in new QueueClient; queues are ready at creation
  QUEUE_CLIENT.prepare?.(); // optional no-op for backward compatibility
}

// ---------------------------------------------------------------------------
// Minimal compatibility helpers for workers
// ---------------------------------------------------------------------------
export function prepareQueue<T>(queue?: Queue<T>) {
  // Optional argument allows calls without a queue
  return queue;
}

export async function startQueue<T>(queue?: Queue<T>) {
  return queue; // No-op
}

// ---------------------------------------------------------------------------
// Link Crawler
// ---------------------------------------------------------------------------
export const zCrawlLinkRequestSchema = z.object({
  bookmarkId: z.string(),
  runInference: z.boolean().optional(),
  archiveFullPage: z.boolean().optional().default(false),
});
export type ZCrawlLinkRequest = z.input<typeof zCrawlLinkRequestSchema>;

export const LinkCrawlerQueue = QUEUE_CLIENT.createQueue<ZCrawlLinkRequest>(
  "link_crawler_queue",
  { defaultJobArgs: { numRetries: 5 }, keepFailedJobs: false },
);

// ---------------------------------------------------------------------------
// Inference Worker
// ---------------------------------------------------------------------------
export const zOpenAIRequestSchema = z.object({
  bookmarkId: z.string(),
  type: z.enum(["summarize", "tag"]).default("tag"),
});
export type ZOpenAIRequest = z.infer<typeof zOpenAIRequestSchema>;

export const OpenAIQueue = QUEUE_CLIENT.createQueue<ZOpenAIRequest>(
  "openai_queue",
  { defaultJobArgs: { numRetries: 3 }, keepFailedJobs: false },
);

// ---------------------------------------------------------------------------
// Search Indexing Worker
// ---------------------------------------------------------------------------
export const zSearchIndexingRequestSchema = z.object({
  bookmarkId: z.string(),
  type: z.enum(["index", "delete"]),
});
export type ZSearchIndexingRequest = z.infer<
  typeof zSearchIndexingRequestSchema
>;

export const SearchIndexingQueue =
  QUEUE_CLIENT.createQueue<ZSearchIndexingRequest>("searching_indexing", {
    defaultJobArgs: { numRetries: 5 },
    keepFailedJobs: false,
  });

export async function triggerSearchReindex(
  bookmarkId: string,
  opts?: Omit<EnqueueOptions, "idempotencyKey">,
) {
  await SearchIndexingQueue.enqueue(
    { bookmarkId, type: "index" },
    { ...opts, idempotencyKey: `index:${bookmarkId}` },
  );
}

// ---------------------------------------------------------------------------
// Tidy Assets Worker
// ---------------------------------------------------------------------------
export const zTidyAssetsRequestSchema = z.object({
  cleanDanglingAssets: z.boolean().optional().default(false),
  syncAssetMetadata: z.boolean().optional().default(false),
});
export type ZTidyAssetsRequest = z.infer<typeof zTidyAssetsRequestSchema>;

export const TidyAssetsQueue = QUEUE_CLIENT.createQueue<ZTidyAssetsRequest>(
  "tidy_assets_queue",
  { defaultJobArgs: { numRetries: 1 }, keepFailedJobs: false },
);

// ---------------------------------------------------------------------------
// Video Worker
// ---------------------------------------------------------------------------
export const zvideoRequestSchema = z.object({
  bookmarkId: z.string(),
  url: z.string(),
});
export type ZVideoRequest = z.infer<typeof zvideoRequestSchema>;

export const VideoWorkerQueue = QUEUE_CLIENT.createQueue<ZVideoRequest>(
  "video_queue",
  { defaultJobArgs: { numRetries: 5 }, keepFailedJobs: false },
);

// ---------------------------------------------------------------------------
// Video Transcription Worker
// ---------------------------------------------------------------------------
export const zVideoTranscriptionRequestSchema = z.object({
  bookmarkId: z.string(),
  sourceUrl: z.string(),
  language: z.string().optional(),
});

export type VideoTranscriptionRequest =
  z.infer<typeof zVideoTranscriptionRequestSchema>;

export const VideoTranscriptionQueue =
  QUEUE_CLIENT.createQueue<VideoTranscriptionRequest>(
    "video_transcription_queue",
    {
      defaultJobArgs: { numRetries: 3 },
      keepFailedJobs: false,
    },
  );


// Helper to enqueue
export async function enqueueVideoTranscription(
  bookmarkId: string,
  sourceUrl: string,
  opts?: Omit<EnqueueOptions, "idempotencyKey">,
) {
  await VideoTranscriptionQueue.enqueue(
    { bookmarkId, sourceUrl },
    {
      ...opts,
      idempotencyKey: `video-transcription:${bookmarkId}`,
    },
  );
}


export type ZVideoTranscriptionRequest = z.infer<
  typeof zVideoTranscriptionRequestSchema
>;  

// ---------------------------------------------------------------------------
// Feed Worker
// ---------------------------------------------------------------------------
export const zFeedRequestSchema = z.object({ feedId: z.string() });
export type ZFeedRequestSchema = z.infer<typeof zFeedRequestSchema>;

export const FeedQueue = QUEUE_CLIENT.createQueue<ZFeedRequestSchema>(
  "feed_queue",
  { defaultJobArgs: { numRetries: 1 }, keepFailedJobs: false },
);

// ---------------------------------------------------------------------------
// Preprocess Assets
// ---------------------------------------------------------------------------
export const zAssetPreprocessingRequestSchema = z.object({
  bookmarkId: z.string(),
  fixMode: z.boolean().optional().default(false),
});
export type AssetPreprocessingRequest = z.infer<
  typeof zAssetPreprocessingRequestSchema
>;

export const AssetPreprocessingQueue =
  QUEUE_CLIENT.createQueue<AssetPreprocessingRequest>(
    "asset_preprocessing_queue",
    { defaultJobArgs: { numRetries: 2 }, keepFailedJobs: false },
  );

// ---------------------------------------------------------------------------
// Webhook Worker
// ---------------------------------------------------------------------------
export const zWebhookRequestSchema = z.object({
  bookmarkId: z.string(),
  operation: z.enum(["crawled", "created", "edited", "ai tagged", "deleted"]),
  userId: z.string().optional(),
});
export type ZWebhookRequest = z.infer<typeof zWebhookRequestSchema>;

export const WebhookQueue = QUEUE_CLIENT.createQueue<ZWebhookRequest>(
  "webhook_queue",
  { defaultJobArgs: { numRetries: 3 }, keepFailedJobs: false },
);

export async function triggerWebhook(
  bookmarkId: string,
  operation: ZWebhookRequest["operation"],
  userId?: string,
  opts?: EnqueueOptions,
) {
  await WebhookQueue.enqueue({ bookmarkId, userId, operation }, opts);
}

// ---------------------------------------------------------------------------
// Admin Maintenance Worker
// ---------------------------------------------------------------------------
export const zAdminMaintenanceTaskSchema = z.object({
  task: z.enum([
    "cleanup",
    "reindex",
    "refreshPlugins",
    "fixAssets",
    "runIntegrityCheck",
  ]),
});
export type ZAdminMaintenanceTask = z.infer<typeof zAdminMaintenanceTaskSchema>;

// Backwards compatibility
export const zAdminMaintenanceRequestSchema = zAdminMaintenanceTaskSchema;
export type ZAdminMaintenanceRequest = ZAdminMaintenanceTask;

export const AdminMaintenanceQueue =
  QUEUE_CLIENT.createQueue<ZAdminMaintenanceTask>("admin_maintenance_queue", {
    defaultJobArgs: { numRetries: 1 },
    keepFailedJobs: false,
  });

// ---------------------------------------------------------------------------
// RuleEngine Worker
// ---------------------------------------------------------------------------
export const zRuleEngineRequestSchema = z.object({
  bookmarkId: z.string(),
  events: z.array(zRuleEngineEventSchema),
});
export type ZRuleEngineRequest = z.infer<typeof zRuleEngineRequestSchema>;

export const RuleEngineQueue = QUEUE_CLIENT.createQueue<ZRuleEngineRequest>(
  "rule_engine_queue",
  { defaultJobArgs: { numRetries: 1 }, keepFailedJobs: false },
);

export async function triggerRuleEngineOnEvent(
  bookmarkId: string,
  events: z.infer<typeof zRuleEngineEventSchema>[],
  opts?: EnqueueOptions,
) {
  await RuleEngineQueue.enqueue({ bookmarkId, events }, opts);
}
