// packages\trpc\routers\videos.ts
import { z } from "zod";
import { TRPCError } from "@trpc/server";

import { router, protectedProcedure } from "../server/trpc";
import { db } from "@karakeep/db";
import {
  bookmarks,
  assets,
  videoTranscripts,
  AssetTypes,
} from "@karakeep/db/schema";

import {
  enqueueVideoTranscription,
} from "@karakeep/shared-server";

import { eq, and } from "drizzle-orm";

/**
 * Videos / Transcription router
 */
export const videosRouter = router({
  /**
   * Start transcription for a video bookmark
   */
  transcribe: protectedProcedure
    .input(
      z.object({
        bookmarkId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.session?.user?.id) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "You must be logged in to transcribe videos",
        });
      }

      const userId = ctx.session.user.id;

      // 1️⃣ Verify bookmark ownership
      const bookmark = await db
        .select()
        .from(bookmarks)
        .where(
          and(
            eq(bookmarks.id, input.bookmarkId),
            eq(bookmarks.userId, userId),
          ),
        )
        .get();

      if (!bookmark) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Bookmark not found",
        });
      }

      // 2️⃣ Find associated video asset
      const videoAsset = await db
        .select()
        .from(assets)
        .where(
          and(
            eq(assets.bookmarkId, bookmark.id),
            eq(assets.assetType, AssetTypes.LINK_VIDEO),
          ),
        )
        .get();

      if (!videoAsset) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No video asset found for this bookmark",
        });
      }

      // 3️⃣ Check if transcript already exists
      const existingTranscript = await db
        .select()
        .from(videoTranscripts)
        .where(eq(videoTranscripts.bookmarkId, bookmark.id))
        .get();

      if (existingTranscript?.status === "completed") {
        return {
          status: "already_transcribed",
        };
      }

      // 4️⃣ Create or update transcript record
      await db
        .insert(videoTranscripts)
        .values({
          bookmarkId: bookmark.id,
          assetId: videoAsset.id,
          status: "pending",
        })
        .onConflictDoUpdate({
          target: videoTranscripts.bookmarkId,
          set: {
            status: "pending",
            modifiedAt: new Date(),
          },
        });

      // 5️⃣ Enqueue transcription job
      await enqueueVideoTranscription(bookmark.id, videoAsset.id);

      return {
        status: "queued",
      };
    }),

  /**
   * Fetch transcript for a bookmark
   */
  getTranscript: protectedProcedure
    .input(
      z.object({
        bookmarkId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (!ctx.session?.user?.id) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "You must be logged in to view transcripts",
        });
      }

      const userId = ctx.session.user.id;

      // Ownership check
      const bookmark = await db
        .select()
        .from(bookmarks)
        .where(
          and(
            eq(bookmarks.id, input.bookmarkId),
            eq(bookmarks.userId, userId),
          ),
        )
        .get();

      if (!bookmark) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Bookmark not found",
        });
      }

      // Fetch transcript
      const transcript = await db
        .select()
        .from(videoTranscripts)
        .where(eq(videoTranscripts.bookmarkId, bookmark.id))
        .get();

      if (!transcript) {
        return {
          status: "not_started",
        };
      }

      return transcript;
    }),
});