// apps/web/hooks/useBookmarkListAdditions.ts
import { useEffect, useRef } from 'react';
import { api } from '@karakeep/shared-react/trpc';
import { useAlerts } from '@/contexts/AlertContext';

export function useBookmarkListAdditions(bookmarkId: string | undefined) {
  const { addListAlert } = useAlerts();
  const previousListsRef = useRef<Set<string>>(new Set());
  const hasShownAlertRef = useRef(false);

  const { data: bookmark, isLoading } = api.bookmarks.getBookmark.useQuery(
    { bookmarkId: bookmarkId! },
    {
      enabled: !!bookmarkId,
      refetchInterval: 3000, // Check every 3 seconds for 30 seconds
      refetchIntervalInBackground: true,
    }
  );

  useEffect(() => {
    if (!bookmarkId || isLoading || hasShownAlertRef.current) return;

    // Set timeout to stop checking after 30 seconds
    const timeout = setTimeout(() => {
      hasShownAlertRef.current = true;
    }, 30000);

    return () => clearTimeout(timeout);
  }, [bookmarkId, isLoading]);

  useEffect(() => {
    if (!bookmark?.lists || bookmark.lists.length === 0 || hasShownAlertRef.current) return;

    const currentLists = new Set(bookmark.lists.map(list => list.id));
    
    // Find new lists that weren't there before
    const newLists = bookmark.lists.filter(list => 
      !previousListsRef.current.has(list.id)
    );

    if (newLists.length > 0) {
      // Show alert for new list additions
      addListAlert({
        bookmarkId: bookmark.id,
        bookmarkTitle: bookmark.title || 'Untitled Bookmark',
        lists: newLists.map(list => ({ id: list.id, name: list.name })),
      });

      hasShownAlertRef.current = true;
    }

    // Update previous lists
    previousListsRef.current = currentLists;
  }, [bookmark, addListAlert]);
}