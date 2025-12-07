// apps\workers\workers\inference\tagging.ts
import { and, Column, eq, inArray, sql } from "drizzle-orm";
import { buildImpersonatingTRPCClient } from "trpc";
import { z } from "zod";

import type { ZOpenAIRequest } from "@karakeep/shared-server";
import type {
  InferenceClient,
  InferenceResponse,
} from "@karakeep/shared/inference";
import { db } from "@karakeep/db";
import {
  bookmarks,
  bookmarkTags,
  customPrompts,
  tagsOnBookmarks,
} from "@karakeep/db/schema";
import {
  triggerRuleEngineOnEvent,
  triggerSearchReindex,
  triggerWebhook,
} from "@karakeep/shared-server";
import { ASSET_TYPES, readAsset } from "@karakeep/shared/assetdb";
import serverConfig from "@karakeep/shared/config";
import logger from "@karakeep/shared/logger";
import { buildImagePrompt, buildTextPrompt } from "@karakeep/shared/prompts";
import { DequeuedJob, EnqueueOptions } from "@karakeep/shared/queueing";
import { Bookmark } from "@karakeep/trpc/models/bookmarks";
import { bookmarkLists, bookmarksInLists } from "@karakeep/db/schema";


const openAIResponseSchema = z.object({
  tags: z.array(z.string()),
});

function parseJsonFromLLMResponse(response: string): unknown {
  const trimmedResponse = response.trim();

  // Try parsing the response as-is first
  try {
    return JSON.parse(trimmedResponse);
  } catch {
    // If that fails, try to extract JSON from markdown code blocks
    const jsonBlockRegex = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/i;
    const match = trimmedResponse.match(jsonBlockRegex);

    if (match) {
      try {
        return JSON.parse(match[1]);
      } catch {
        // Fall through to other extraction methods
      }
    }

    // Try to find JSON object boundaries in the text
    const jsonObjectRegex = /\{[\s\S]*\}/;
    const objectMatch = trimmedResponse.match(jsonObjectRegex);

    if (objectMatch) {
      try {
        return JSON.parse(objectMatch[0]);
      } catch {
        // Fall through to final attempt
      }
    }

    // Last resort: try to parse the original response again to get the original error
    return JSON.parse(trimmedResponse);
  }
}

function tagNormalizer(col: Column) {
  function normalizeTag(tag: string) {
    return tag.toLowerCase().replace(/[ \-_]/g, "");
  }

  return {
    normalizeTag,
    sql: sql`lower(replace(replace(replace(${col}, ' ', ''), '-', ''), '_', ''))`,
  };
}
async function buildPrompt(
  bookmark: NonNullable<Awaited<ReturnType<typeof fetchBookmark>>>,
): Promise<string | null> {
  const prompts = await fetchCustomPrompts(bookmark.userId, "text");
  if (bookmark.link) {
    let content =
      (await Bookmark.getBookmarkPlainTextContent(
        bookmark.link,
        bookmark.userId,
      )) ?? "";

    if (!bookmark.link.description && !content) {
      // No content to infer from; signal skip to avoid marking job as failed
      logger.info(
        `[inference] No content found for link "${bookmark.id}". Skipping tagging.`,
      );
      return null;
    }
    return buildTextPrompt(
      serverConfig.inference.inferredTagLang,
      prompts,
      `URL: ${bookmark.link.url}
Title: ${bookmark.link.title ?? ""}
Description: ${bookmark.link.description ?? ""}
Content: ${content ?? ""}`,
      serverConfig.inference.contextLength,
    );
  }

  if (bookmark.text) {
    return buildTextPrompt(
      serverConfig.inference.inferredTagLang,
      prompts,
      bookmark.text.text ?? "",
      serverConfig.inference.contextLength,
    );
  }

  throw new Error("Unknown bookmark type");
}

async function inferTagsFromImage(
  jobId: string,
  bookmark: NonNullable<Awaited<ReturnType<typeof fetchBookmark>>>,
  inferenceClient: InferenceClient,
  abortSignal: AbortSignal,
): Promise<InferenceResponse | null> {
  const { asset, metadata } = await readAsset({
    userId: bookmark.userId,
    assetId: bookmark.asset.assetId,
  });

  if (!asset) {
    throw new Error(
      `[inference][${jobId}] AssetId ${bookmark.asset.assetId} for bookmark ${bookmark.id} not found`,
    );
  }
  if (metadata.contentType === ASSET_TYPES.IMAGE_GIF) {
    logger.info(
      `[inference][${jobId}] Skipping inference for bookmark with id "${bookmark.id}" because it's a GIF.`,
    );
    return null;
  }

  const base64 = asset.toString("base64");
  return inferenceClient.inferFromImage(
    buildImagePrompt(
      serverConfig.inference.inferredTagLang,
      await fetchCustomPrompts(bookmark.userId, "images"),
    ),
    metadata.contentType,
    base64,
    { schema: openAIResponseSchema, abortSignal },
  );
}

async function fetchCustomPrompts(
  userId: string,
  appliesTo: "text" | "images",
) {
  const prompts = await db.query.customPrompts.findMany({
    where: and(
      eq(customPrompts.userId, userId),
      inArray(customPrompts.appliesTo, ["all_tagging", appliesTo]),
    ),
    columns: {
      text: true,
    },
  });

  let promptTexts = prompts.map((p) => p.text);
  if (containsTagsPlaceholder(prompts)) {
    promptTexts = await replaceTagsPlaceholders(promptTexts, userId);
  }

  return promptTexts;
}

async function replaceTagsPlaceholders(
  prompts: string[],
  userId: string,
): Promise<string[]> {
  const api = await buildImpersonatingTRPCClient(userId);
  const tags = (await api.tags.list({})).tags;
  const tagsString = `[${tags.map((tag) => tag.name).join(", ")}]`;
  const aiTagsString = `[${tags
    .filter((tag) => tag.numBookmarksByAttachedType.human ?? true)
    .map((tag) => tag.name)
    .join(", ")}]`;
  const userTagsString = `[${tags
    .filter((tag) => tag.numBookmarksByAttachedType.human ?? false)
    .map((tag) => tag.name)
    .join(", ")}]`;

  return prompts.map((p) =>
    p
      .replaceAll("$tags", tagsString)
      .replaceAll("$aiTags", aiTagsString)
      .replaceAll("$userTags", userTagsString),
  );
}

function containsTagsPlaceholder(prompts: { text: string }[]): boolean {
  return (
    prompts.filter(
      (p) =>
        p.text.includes("$tags") ||
        p.text.includes("$aiTags") ||
        p.text.includes("$userTags"),
    ).length > 0
  );
}

async function inferTagsFromPDF(
  _jobId: string,
  bookmark: NonNullable<Awaited<ReturnType<typeof fetchBookmark>>>,
  inferenceClient: InferenceClient,
  abortSignal: AbortSignal,
) {
  const prompt = buildTextPrompt(
    serverConfig.inference.inferredTagLang,
    await fetchCustomPrompts(bookmark.userId, "text"),
    `Content: ${bookmark.asset.content}`,
    serverConfig.inference.contextLength,
  );
  return inferenceClient.inferFromText(prompt, {
    schema: openAIResponseSchema,
    abortSignal,
  });
}

async function inferTagsFromText(
  bookmark: NonNullable<Awaited<ReturnType<typeof fetchBookmark>>>,
  inferenceClient: InferenceClient,
  abortSignal: AbortSignal,
) {
  const prompt = await buildPrompt(bookmark);
  if (!prompt) {
    return null;
  }
  return await inferenceClient.inferFromText(prompt, {
    schema: openAIResponseSchema,
    abortSignal,
  });
}

async function inferTags(
  jobId: string,
  bookmark: NonNullable<Awaited<ReturnType<typeof fetchBookmark>>>,
  inferenceClient: InferenceClient,
  abortSignal: AbortSignal,
) {
  let response: InferenceResponse | null;
  if (bookmark.link || bookmark.text) {
    response = await inferTagsFromText(bookmark, inferenceClient, abortSignal);
  } else if (bookmark.asset) {
    switch (bookmark.asset.assetType) {
      case "image":
        response = await inferTagsFromImage(
          jobId,
          bookmark,
          inferenceClient,
          abortSignal,
        );
        break;
      case "pdf":
        response = await inferTagsFromPDF(
          jobId,
          bookmark,
          inferenceClient,
          abortSignal,
        );
        break;
      default:
        throw new Error(`[inference][${jobId}] Unsupported bookmark type`);
    }
  } else {
    throw new Error(`[inference][${jobId}] Unsupported bookmark type`);
  }

  if (!response) {
    // Skipped due to missing content or prompt; propagate skip
    return null;
  }

  try {
    let tags = openAIResponseSchema.parse(
      parseJsonFromLLMResponse(response.response),
    ).tags;
    logger.info(
      `[inference][${jobId}] Inferring tag for bookmark "${bookmark.id}" used ${response.totalTokens} tokens and inferred: ${tags}`,
    );

    // Sometimes the tags contain the hashtag symbol, let's strip them out if they do.
    // Additionally, trim the tags to prevent whitespaces at the beginning/the end of the tag.
    tags = tags.map((t) => {
      let tag = t;
      if (tag.startsWith("#")) {
        tag = t.slice(1);
      }
      return tag.trim();
    });

    return tags;
  } catch (e) {
    const responseSneak = response.response.substring(0, 20);
    throw new Error(
      `[inference][${jobId}] The model ignored our prompt and didn't respond with the expected JSON: ${JSON.stringify(e)}. Here's a sneak peak from the response: ${responseSneak}`,
    );
  }
}

async function connectTags(
  bookmarkId: string,
  inferredTags: string[],
  userId: string,
): Promise<{ 
  addedToListIds: string[], 
  matchingLists: Array<{listId: string, listName: string, matchedTag: string}> 
}> {
  if (inferredTags.length == 0) {
    return { addedToListIds: [], matchingLists: [] };
  }

  // Helper function to find lists by similar tag names
  async function findListsBySimilarTagNames(
    userId: string, 
    tagNames: string[]
  ): Promise<{listId: string, listName: string, matchedTag: string}[]> {
    if (tagNames.length === 0) {
      return [];
    }

    const allLists = await db.query.bookmarkLists.findMany({
      where: eq(bookmarkLists.userId, userId),
      columns: {
        id: true,
        name: true,
      },
    });

    const results: {listId: string, listName: string, matchedTag: string}[] = [];
    
    // For each list, check if it matches any tag
    for (const list of allLists) {
      const listNameLower = list.name.toLowerCase();
      
      // Find which tag(s) match this list
      for (const tag of tagNames) {
        const tagLower = tag.toLowerCase();
        
        // Check for substring matches (list name contains tag or vice versa)
        if (listNameLower.includes(tagLower) || tagLower.includes(listNameLower)) {
          results.push({
            listId: list.id,
            listName: list.name,
            matchedTag: tag
          });
          break; // Only match once per list
        }
      }
    }
    
    return results;
  }

  // Find matching lists before starting transaction
  const matchingLists = await findListsBySimilarTagNames(userId, inferredTags);
  
  await db.transaction(async (tx) => {
    // Attempt to match existing tags with the new ones
    const { matchedTagIds, notFoundTagNames } = await (async () => {
      const { normalizeTag, sql: normalizedTagSql } = tagNormalizer(
        bookmarkTags.name,
      );
      const normalizedInferredTags = inferredTags.map((t) => ({
        originalTag: t,
        normalizedTag: normalizeTag(t),
      }));

      const matchedTags = await tx.query.bookmarkTags.findMany({
        where: and(
          eq(bookmarkTags.userId, userId),
          inArray(
            normalizedTagSql,
            normalizedInferredTags.map((t) => t.normalizedTag),
          ),
        ),
      });

      const matchedTagIds = matchedTags.map((r) => r.id);
      const notFoundTagNames = normalizedInferredTags
        .filter(
          (t) =>
            !matchedTags.some(
              (mt) => normalizeTag(mt.name) === t.normalizedTag,
            ),
        )
        .map((t) => t.originalTag);

      return { matchedTagIds, notFoundTagNames };
    })();

    // Create tags that didn't exist previously
    let newTagIds: string[] = [];
    if (notFoundTagNames.length > 0) {
      newTagIds = (
        await tx
          .insert(bookmarkTags)
          .values(
            notFoundTagNames.map((t) => ({
              name: t,
              userId,
            })),
          )
          .onConflictDoNothing()
          .returning()
      ).map((t) => t.id);
    }

    // Delete old AI tags
    const detachedTags = await tx
      .delete(tagsOnBookmarks)
      .where(
        and(
          eq(tagsOnBookmarks.attachedBy, "ai"),
          eq(tagsOnBookmarks.bookmarkId, bookmarkId),
        ),
      )
      .returning();

    const allTagIds = new Set([...matchedTagIds, ...newTagIds]);

    // Attach new tags
    const attachedTags = await tx
      .insert(tagsOnBookmarks)
      .values(
        [...allTagIds].map((tagId) => ({
          tagId,
          bookmarkId,
          attachedBy: "ai" as const,
        })),
      )
      .onConflictDoNothing()
      .returning();

    // Add bookmark to matching lists (if any)
    if (matchingLists.length > 0) {
      await tx.insert(bookmarksInLists).values(
        matchingLists.map(list => ({
          bookmarkId,
          listId: list.listId,
          addedAt: new Date(),
        }))
      ).onConflictDoNothing();
    }

    // Trigger rule engine for tag changes
    await triggerRuleEngineOnEvent(bookmarkId, [
      ...detachedTags.map((t) => ({
        type: "tagRemoved" as const,
        tagId: t.tagId,
      })),
      ...attachedTags.map((t) => ({
        type: "tagAdded" as const,
        tagId: t.tagId,
      })),
    ]);
  });

  return { 
    addedToListIds: matchingLists.map(list => list.listId),
    matchingLists
  };
}

async function fetchBookmark(linkId: string) {
  return await db.query.bookmarks.findFirst({
    where: eq(bookmarks.id, linkId),
    with: {
      link: true,
      text: true,
      asset: true,
    },
  });
}

export async function runTagging(
  bookmarkId: string,
  job: DequeuedJob<ZOpenAIRequest>,
  inferenceClient: InferenceClient,
) {
  if (!serverConfig.inference.enableAutoTagging) {
    logger.debug(
      `[inference][${job.id}] Skipping tagging job for bookmark with id "${bookmarkId}" because it's disabled in the config.`,
    );
    return;
  }
  const jobId = job.id;
  const bookmark = await fetchBookmark(bookmarkId);
  if (!bookmark) {
    throw new Error(
      `[inference][${jobId}] bookmark with id ${bookmarkId} was not found`,
    );
  }

  logger.info(
    `[inference][${jobId}] Starting an inference job for bookmark with id "${bookmark.id}"`,
  );

  const tags = await inferTags(
    jobId,
    bookmark,
    inferenceClient,
    job.abortSignal,
  );

  if (tags === null) {
    logger.info(
      `[inference][${jobId}] Skipping tagging for bookmark "${bookmark.id}" due to missing content.`,
    );
    return;
  }

  // Get result which now includes list additions
  const { addedToListIds, matchingLists } = await connectTags(bookmarkId, tags, bookmark.userId);

  // Log about lists if any were matched
  if (matchingLists && matchingLists.length > 0) {
    const listNames = matchingLists.map(l => l.listName).join(', ');
    const matchedTags = matchingLists.map(l => `"${l.matchedTag}"`).join(', ');
    
    logger.info(
      `[inference][${jobId}] Bookmark "${bookmark.id}" automatically added to ${matchingLists.length} list(s): ${listNames}. Matched tags: ${matchedTags}`,
    );
    
    // Store the list addition information for the frontend
    // This could be stored in a temporary cache or returned via API
    await triggerWebhook(bookmarkId, "added_to_lists", {
      bookmarkId,
      bookmarkTitle: bookmark.title || bookmark.link?.title || "Untitled Bookmark",
      lists: matchingLists,
      matchedTags: tags,
      timestamp: new Date().toISOString()
    }, { priority: job.priority });
  }

  // Propagate priority to child jobs
  const enqueueOpts: EnqueueOptions = {
    priority: job.priority,
  };

  // Trigger a webhook for AI tagging
  await triggerWebhook(bookmarkId, "ai tagged", undefined, enqueueOpts);

  // Update the search index
  await triggerSearchReindex(bookmarkId, enqueueOpts);
}

// Add this function in tagging.ts after the other helper functions
async function findListsBySimilarTagNames(
  userId: string, 
  tagNames: string[]
): Promise<{listId: string, listName: string, matchedTag: string}[]> {
  if (tagNames.length === 0) {
    return [];
  }

  // First, get all user's lists
  const allLists = await db.query.bookmarkLists.findMany({
    where: eq(bookmarkLists.userId, userId),
    columns: {
      id: true,
      name: true,
    },
  });

  const results: {listId: string, listName: string, matchedTag: string}[] = [];
  
  // For each list, check if it matches any tag
  for (const list of allLists) {
    const listNameLower = list.name.toLowerCase();
    
    // Find which tag(s) match this list
    for (const tag of tagNames) {
      const tagLower = tag.toLowerCase();
      
      // Check for various types of matches
      if (listNameLower.includes(tagLower) || tagLower.includes(listNameLower)) {
        // Found a match - list name contains tag or tag contains list name
        results.push({
          listId: list.id,
          listName: list.name,
          matchedTag: tag
        });
        break; // Only match once per list
      }
      
      // Optional: Add more sophisticated matching
      // Check for word boundaries or partial matches
      const listWords = listNameLower.split(/[\s\-_]+/);
      const tagWords = tagLower.split(/[\s\-_]+/);
      
      for (const listWord of listWords) {
        for (const tagWord of tagWords) {
          if (listWord.includes(tagWord) || tagWord.includes(listWord)) {
            // Word-level match
            if (!results.some(r => r.listId === list.id)) {
              results.push({
                listId: list.id,
                listName: list.name,
                matchedTag: tag
              });
            }
            break;
          }
        }
        if (results.some(r => r.listId === list.id)) break;
      }
    }
  }
  
  return results;
}

// Alternative: More strict matching function
async function findListsByExactOrPartialMatch(
  userId: string, 
  tagNames: string[]
): Promise<{listId: string, listName: string, matchedTag: string}[]> {
  if (tagNames.length === 0) {
    return [];
  }

  const allLists = await db.query.bookmarkLists.findMany({
    where: eq(bookmarkLists.userId, userId),
    columns: {
      id: true,
      name: true,
    },
  });

  const results: {listId: string, listName: string, matchedTag: string}[] = [];
  
  // Create normalized versions for comparison
  const normalizedTags = tagNames.map(tag => ({
    original: tag,
    normalized: tag.toLowerCase().replace(/[^a-z0-9]/g, '')
  }));
  
  for (const list of allLists) {
    const listNormalized = list.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    
    for (const tag of normalizedTags) {
      // Check different matching strategies
      if (
        // Exact substring match
        listNormalized.includes(tag.normalized) ||
        tag.normalized.includes(listNormalized) ||
        // Common prefix (at least 4 characters)
        (tag.normalized.length >= 4 && listNormalized.startsWith(tag.normalized.substring(0, 4))) ||
        (listNormalized.length >= 4 && tag.normalized.startsWith(listNormalized.substring(0, 4)))
      ) {
        if (!results.some(r => r.listId === list.id)) {
          results.push({
            listId: list.id,
            listName: list.name,
            matchedTag: tag.original
          });
        }
        break;
      }
    }
  }
  
  return results;
}
