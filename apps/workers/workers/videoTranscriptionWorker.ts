// apps/workers/workers/videoTranscriptionWorker.ts
import { getQueueClient } from "@karakeep/shared/queueing";
import {
  VideoTranscriptionQueue,
  zVideoTranscriptionRequestSchema,
  type VideoTranscriptionRequest,
} from "@karakeep/shared-server";

import { db } from "@karakeep/db";
import { videoTranscripts, assets } from "@karakeep/db/schema";
import { eq } from "drizzle-orm";

import logger from "@karakeep/shared/logger";

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";

import OpenAI from "openai";

const exec = promisify(execFile);
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export class VideoTranscriptionWorker {
  private runner: { stop(): void };

  private constructor(runner: { stop(): void }) {
    this.runner = runner;
  }

  static async build(): Promise<VideoTranscriptionWorker> {
    const queueClient = await getQueueClient();

    const runner = queueClient.createRunner(
      VideoTranscriptionQueue,
      {
        run: async (job) => {
          await handleVideoTranscriptionJob(job.data);
        },
      },
      {
        concurrency: 1,
        timeoutSecs: 60 * 30, // up to 30 minutes for transcription
        pollIntervalMs: 1_000,
        validator: zVideoTranscriptionRequestSchema,
      },
    );

    return new VideoTranscriptionWorker(runner);
  }

  async run(): Promise<void> {
    logger.info("[video-transcription] worker started");
  }

  stop(): void {
    logger.info("[video-transcription] worker stopping");
    this.runner.stop();
  }
}

/**
 * Actual job handler
 */
async function handleVideoTranscriptionJob(job: VideoTranscriptionRequest): Promise<void> {
  const { bookmarkId, assetId, language } = job;

  try {
    logger.info(`[transcribe] starting job`, { bookmarkId, assetId });

    // 1️⃣ Mark as processing
    await db
      .insert(videoTranscripts)
      .values({
        bookmarkId,
        assetId,
        status: "processing",
      })
      .onConflictDoNothing();

    // 2️⃣ Load asset
    const asset = await db
      .select()
      .from(assets)
      .where(eq(assets.id, assetId))
      .get();

    if (!asset || !asset.fileName) {
      throw new Error(`Invalid asset ${assetId}`);
    }

    const assetDir = path.join(process.env.DATA_DIR!, "assets", asset.id);
    const videoPath = path.join(assetDir, asset.fileName);
    const audioPath = path.join(assetDir, "audio.wav");

    // 3️⃣ Extract audio
    logger.info("[transcribe] extracting audio");
    await exec("ffmpeg", [
      "-y",
      "-i",
      videoPath,
      "-vn",
      "-acodec",
      "pcm_s16le",
      audioPath,
    ]);

    // 4️⃣ Transcribe using OpenAI
    logger.info("[transcribe] sending audio to OpenAI");
    const transcriptText = await transcribeAudio(audioPath, language);

    // 5️⃣ Save transcript
    await db
      .update(videoTranscripts)
      .set({
        status: "completed",
        text: transcriptText,
      })
      .where(eq(videoTranscripts.bookmarkId, bookmarkId));

    // 6️⃣ Cleanup
    await fsPromises.unlink(audioPath);

    logger.info("[transcribe] completed successfully", { bookmarkId });
  } catch (err) {
    logger.error("[transcribe] failed", err);

    await db
      .update(videoTranscripts)
      .set({ status: "failed" })
      .where(eq(videoTranscripts.bookmarkId, bookmarkId));
  }
}

/**
 * OpenAI transcription helper
 */
async function transcribeAudio(audioPath: string, language?: string): Promise<string> {
  const response = await openai.audio.transcriptions.create({
    file: fs.createReadStream(audioPath),
    model: "gpt-4o-transcribe",
    language,
  });

  return response.text;
}

// Export the job handler function if needed elsewhere
export { handleVideoTranscriptionJob };