// apps/web/components/dashboard/bookmarks/BookmarkCard.tsx
import { api } from "@/lib/trpc";

import { BookmarkTypes, ZBookmark } from "@karakeep/shared/types/bookmarks";
import { getBookmarkRefreshInterval } from "@karakeep/shared/utils/bookmarkUtils";

import AssetCard from "./AssetCard";
import LinkCard from "./LinkCard";
import TextCard from "./TextCard";
import UnknownCard from "./UnknownCard";

export default function BookmarkCard({
  bookmark: initialData,
  className,
}: {
  bookmark: ZBookmark;
  className?: string;
}) {
  /* ---------------------------------- */
  /* Live bookmark data */
  /* ---------------------------------- */
  const { data: bookmark } = api.bookmarks.getBookmark.useQuery(
    {
      bookmarkId: initialData.id,
    },
    {
      initialData,
      refetchInterval: (query) => {
        const data = query.state.data;
        if (!data) return false;
        return getBookmarkRefreshInterval(data);
      },
    },
  );

  /* ---------------------------------- */
  /* Lists for this bookmark */
  /* ---------------------------------- */
  const { data: listsData } = api.lists.getListsOfBookmark.useQuery(
    { bookmarkId: bookmark.id },
    {
      enabled: !!bookmark.id, // safety guard
    },
  );

  const lists = listsData?.lists ?? [];

  /* ---------------------------------- */
  /* Render by type */
  /* ---------------------------------- */
  switch (bookmark.content.type) {
    case BookmarkTypes.LINK:
      return (
        <LinkCard
          className={className}
          bookmark={{ ...bookmark, content: bookmark.content }}
          lists={lists}
        />
      );

    case BookmarkTypes.TEXT:
      return (
        <TextCard
          className={className}
          bookmark={{ ...bookmark, content: bookmark.content }}
          lists={lists}
        />
      );

    case BookmarkTypes.ASSET:
      return (
        <AssetCard
          className={className}
          bookmark={{ ...bookmark, content: bookmark.content }}
        />
      );

    case BookmarkTypes.UNKNOWN:
      return <UnknownCard className={className} bookmark={bookmark} />;
  }
}
