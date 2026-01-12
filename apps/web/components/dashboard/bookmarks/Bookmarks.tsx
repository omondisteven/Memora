import { redirect } from "next/navigation";
import { Separator } from "@/components/ui/separator";
import { api } from "@/server/api/client";
import { getServerAuthSession } from "@/server/auth";

import type { ZGetBookmarksRequest } from "@karakeep/shared/types/bookmarks";

import UpdatableBookmarksGrid from "./UpdatableBookmarksGrid";

// Define a minimal type for bookmark with optional rssFeedId
interface BookmarkWithRss {
  rssFeedId?: string | null;
  [key: string]: any; // Allow other properties
}

export default async function Bookmarks({
  query,
  header,
  showDivider,
  showEditorCard = false,
  excludeRssFeeds = false,
}: {
  query: Omit<ZGetBookmarksRequest, "sortOrder" | "includeContent">;
  header?: React.ReactNode;
  showDivider?: boolean;
  showEditorCard?: boolean;
  excludeRssFeeds?: boolean;
}) {
  const session = await getServerAuthSession();
  if (!session) {
    redirect("/");
  }

  const bookmarks = await api.bookmarks.getBookmarks({
    ...query,
  });

  // Filter out RSS feed bookmarks if excludeRssFeeds is true
  const filteredBookmarks = excludeRssFeeds 
    ? {
        ...bookmarks,
        bookmarks: bookmarks.bookmarks?.filter(
          (bookmark: BookmarkWithRss) => {
            // Check if rssFeedId exists and has a value
            return !bookmark.rssFeedId;
          }
        ) || [],
      }
    : bookmarks;

  return (
    <div className="flex flex-col gap-3">
      {header}
      {showDivider && <Separator />}
      <UpdatableBookmarksGrid
        query={query}
        bookmarks={filteredBookmarks}
        showEditorCard={showEditorCard}
      />
    </div>
  );
}