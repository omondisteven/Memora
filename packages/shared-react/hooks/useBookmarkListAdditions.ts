// packages/shared-react/hooks/useBookmarkListAdditions.ts
import { useEffect, useRef } from 'react';
import { useAlerts } from '../contexts/AlertContext';
import { api } from '../trpc';

export function useBookmarkListAdditions(bookmarkId: string | undefined) {
  const { addListAlert } = useAlerts();
  const previousListsRef = useRef<Set<string>>(new Set());
  const hasShownAlertRef = useRef(false);
  const bookmarkCreatedTimeRef = useRef<number | null>(null);

  // Query for the bookmark's lists with polling
  const { data: listsData } = api.lists.getListsOfBookmark.useQuery(
    { bookmarkId: bookmarkId! },
    {
      enabled: !!bookmarkId,
      refetchInterval: 3000,
      refetchIntervalInBackground: true,
    }
  );

  // Get bookmark title
  const { data: bookmark } = api.bookmarks.getBookmark.useQuery(
    { bookmarkId: bookmarkId! },
    {
      enabled: !!bookmarkId,
    }
  );

  // Initialize creation time
  useEffect(() => {
    if (bookmarkId && !bookmarkCreatedTimeRef.current) {
      bookmarkCreatedTimeRef.current = Date.now();
    }
  }, [bookmarkId]);

  // Stop checking after 30 seconds
  useEffect(() => {
    if (!bookmarkId || hasShownAlertRef.current) return;
    const checkTime = bookmarkCreatedTimeRef.current;
    if (!checkTime) return;

    const timeSinceCreation = Date.now() - checkTime;
    if (timeSinceCreation > 30000) {
      hasShownAlertRef.current = true;
    }
  }, [bookmarkId]);

  // Check for new list additions
  useEffect(() => {
    if (!listsData?.lists || !bookmark || hasShownAlertRef.current) return;

    const lists = listsData.lists;
    const currentLists = new Set(lists.map(list => list.id));
    
    // Find new lists
    const newLists = lists.filter(list => 
      !previousListsRef.current.has(list.id)
    );

    if (newLists.length > 0) {
      addListAlert({
        bookmarkId: bookmark.id,
        bookmarkTitle: bookmark.title || 'Untitled Bookmark',
        lists: newLists.map(list => ({ id: list.id, name: list.name })),
      });

      hasShownAlertRef.current = true;
    }

    // Update previous lists
    previousListsRef.current = currentLists;
  }, [listsData, bookmark, addListAlert]);

  return {
    isWatching: !!bookmarkId && !hasShownAlertRef.current,
    hasShownAlert: hasShownAlertRef.current,
  };
}