// packages/shared-react/hooks/useCreateBookmarkWithListAlert.ts
import { useState } from "react";
import { useAlerts } from "../contexts/AlertContext";
import { api } from "../trpc";
import { useBookmarkListAdditions } from "./useBookmarkListAdditions";

// Create a new hook that combines bookmark creation with list addition alerts
export function useCreateBookmarkWithListAlert(
  ...opts: Parameters<typeof api.bookmarks.createBookmark.useMutation>
) {
  const apiUtils = api.useUtils();
  const [createdBookmarkId, setCreatedBookmarkId] = useState<string | undefined>();
  
  // Watch for list additions on the created bookmark
  const { isWatching } = useBookmarkListAdditions(createdBookmarkId);

  const mutation = api.bookmarks.createBookmark.useMutation({
    ...opts[0],
    onSuccess: (res, req, meta, context) => {
      // Set the created bookmark ID to start watching for list additions
      setCreatedBookmarkId(res.id);
      
      apiUtils.bookmarks.getBookmarks.invalidate();
      apiUtils.bookmarks.searchBookmarks.invalidate();
      apiUtils.lists.stats.invalidate();
      
      // Call the original onSuccess if provided
      return opts[0]?.onSuccess?.(res, req, meta, context);
    },
  });

  return {
    ...mutation,
    createdBookmarkId,
    isWatchingForListAdditions: isWatching,
  };
}