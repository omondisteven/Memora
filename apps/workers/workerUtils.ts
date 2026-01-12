// apps\workers\workerUtils.ts
import { eq } from "drizzle-orm";

import { db, KarakeepDBTransaction } from "@karakeep/db";
import { 
  assets, 
  AssetTypes, 
  bookmarks, 
  bookmarkLinks  // ← Add this import
} from "@karakeep/db/schema";

type DBAssetType = typeof assets.$inferInsert;
export async function updateAsset(
  oldAssetId: string | undefined,
  newAsset: DBAssetType,
  txn: KarakeepDBTransaction,
) {
  if (oldAssetId) {
    await txn.delete(assets).where(eq(assets.id, oldAssetId));
  }

  await txn.insert(assets).values(newAsset);
}

export async function getBookmarkDetails(bookmarkId: string) {
  // Query bookmarks with related link and assets
  const result = await db.select({
    bookmarkId: bookmarks.id,
    userId: bookmarks.userId,
    url: bookmarkLinks.url,
    assetId: assets.id,
    assetType: assets.assetType,
  })
  .from(bookmarks)
  .leftJoin(bookmarkLinks, eq(bookmarks.id, bookmarkLinks.id))
  .leftJoin(assets, eq(bookmarks.id, assets.bookmarkId))
  .where(eq(bookmarks.id, bookmarkId));

  if (result.length === 0 || !result[0].url) {
    throw new Error("The bookmark either doesn't exist or is not a link");
  }

  const userId = result[0].userId;
  const url = result[0].url;
  
  // Filter out null assets and group by type
  const assetsList = result
    .filter(row => row.assetId && row.assetType)
    .map(row => ({
      id: row.assetId!,
      assetType: row.assetType! as AssetTypes
    }));

  return {
    url,
    userId,
    screenshotAssetId: assetsList.find(
      (a) => a.assetType === AssetTypes.LINK_SCREENSHOT,
    )?.id,
    imageAssetId: assetsList.find(
      (a) => a.assetType === AssetTypes.LINK_BANNER_IMAGE,
    )?.id,
    fullPageArchiveAssetId: assetsList.find(
      (a) => a.assetType === AssetTypes.LINK_FULL_PAGE_ARCHIVE,
    )?.id,
    videoAssetId: assetsList.find(
      (a) => a.assetType === AssetTypes.LINK_VIDEO,
    )?.id,
    precrawledArchiveAssetId: assetsList
      .filter((a) => a.assetType === AssetTypes.LINK_PRECRAWLED_ARCHIVE)
      .at(-1)?.id,
    contentAssetId: assetsList.find(
      (a) => a.assetType === AssetTypes.LINK_HTML_CONTENT,
    )?.id,
  };
}