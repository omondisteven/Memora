import { count, eq, sum } from "drizzle-orm";

import type { DB, KarakeepDBTransaction } from "@karakeep/db";
import { assets, bookmarks, users } from "@karakeep/db/schema";
import { QuotaApproved } from "@karakeep/shared/storageQuota";

export class StorageQuotaError extends Error {
  constructor(
    public readonly currentUsage: number,
    public readonly quota: number,
    public readonly requestedSize: number,
  ) {
    super(
      `Storage quota exceeded. Current usage: ${Math.round(currentUsage / 1024 / 1024)}MB, Quota: ${Math.round(quota / 1024 / 1024)}MB, Requested: ${Math.round(requestedSize / 1024 / 1024)}MB`,
    );
    this.name = "StorageQuotaError";
  }
}

// Helper function to safely access users query
function getUsersQuery(db: DB | KarakeepDBTransaction) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbWithQuery = db as any;

  if (!dbWithQuery.query?.users) {
    throw new Error("Database query interface does not have 'users' table");
  }

  return dbWithQuery.query.users as {
    findFirst: (args: {
      where: unknown;
      columns: { bookmarkQuota?: boolean; storageQuota?: boolean };
    }) => Promise<{
      bookmarkQuota?: number | null;
      storageQuota?: number | null;
    } | null>;
  };
}

export class QuotaService {
  static async canCreateBookmark(db: DB, userId: string) {
    const usersQuery = getUsersQuery(db);

    const user = await usersQuery.findFirst({
      where: eq(users.id, userId),
      columns: {
        bookmarkQuota: true,
      },
    });

    if (user?.bookmarkQuota !== null && user?.bookmarkQuota !== undefined) {
      const currentBookmarkCount = await db
        .select({ count: count() })
        .from(bookmarks)
        .where(eq(bookmarks.userId, userId));

      if (currentBookmarkCount[0]!.count >= user.bookmarkQuota) {
        return {
          result: false,
          error: `Bookmark quota exceeded. You can only have ${user.bookmarkQuota} bookmarks.`,
        } as const;
      }
    }
    return {
      result: true,
    } as const;
  }

  static async checkStorageQuota(
    db: DB | KarakeepDBTransaction,
    userId: string,
    requestedSize: number,
  ): Promise<QuotaApproved> {
    const usersQuery = getUsersQuery(db);

    const user = await usersQuery.findFirst({
      where: eq(users.id, userId),
      columns: {
        storageQuota: true,
      },
    });

    if (user?.storageQuota === null || user?.storageQuota === undefined) {
      // No quota limit - approve the request
      return QuotaApproved._create(userId, requestedSize);
    }

    const currentUsage = await this.getCurrentStorageUsage(db, userId);

    if (currentUsage + requestedSize > user.storageQuota) {
      throw new StorageQuotaError(
        currentUsage,
        user.storageQuota,
        requestedSize,
      );
    }

    // Quota check passed - return approval token
    return QuotaApproved._create(userId, requestedSize);
  }

  static async getCurrentStorageUsage(
    db: DB | KarakeepDBTransaction,
    userId: string,
  ): Promise<number> {
    const currentUsageResult = await db
      .select({ totalSize: sum(assets.size) })
      .from(assets)
      .where(eq(assets.userId, userId));

    const totalSize = currentUsageResult[0]?.totalSize;
    return totalSize ? Number(totalSize) : 0;
  }
}
