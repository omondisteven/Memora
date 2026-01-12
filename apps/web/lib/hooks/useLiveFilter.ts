// apps/web/lib/hooks/useLiveFilter.ts
import { useState, useEffect, useCallback } from 'react';
import { useDebounce } from './useDebounce';

export function useLiveFilter<T extends { id: string }>(
  items: T[],
  searchFields: (keyof T)[],
  options?: {
    debounceMs?: number;
    minQueryLength?: number;
  }
) {
  const [query, setQuery] = useState('');
  const [filteredItems, setFilteredItems] = useState(items);
  const debouncedQuery = useDebounce(query, options?.debounceMs || 300);
  
  const filterItems = useCallback(() => {
    if (!debouncedQuery.trim() || debouncedQuery.length < (options?.minQueryLength || 2)) {
      setFilteredItems(items);
      return;
    }
    
    const lowercasedQuery = debouncedQuery.toLowerCase();
    const filtered = items.filter(item => {
      return searchFields.some(field => {
        const value = item[field];
        if (typeof value === 'string') {
          return value.toLowerCase().includes(lowercasedQuery);
        }
        return false;
      });
    });
    
    setFilteredItems(filtered);
  }, [debouncedQuery, items, searchFields, options?.minQueryLength]);
  
  useEffect(() => {
    filterItems();
  }, [filterItems]);
  
  return {
    query,
    setQuery,
    filteredItems,
    isEmpty: filteredItems.length === 0 && debouncedQuery.length >= (options?.minQueryLength || 2),
  };
}

// Usage in a component:
/*
const { query, setQuery, filteredItems } = useLiveFilter(bookmarks, [
  'title', 'url', 'description', 'note'
]);
*/