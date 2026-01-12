// apps/web/components/dashboard/search/SearchInput.tsx
"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDoBookmarkSearch } from "@/lib/hooks/bookmark-search";
import { useTranslation } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { History, Globe } from "lucide-react";

import { useSearchHistory } from "@karakeep/shared-react/hooks/search-history";

import { EditListModal } from "../lists/EditListModal_old";
import QueryExplainerTooltip from "./QueryExplainerTooltip";
import { api } from "@/lib/trpc";
import { useDebounce } from "@/lib/hooks/useDebounce";

const MAX_DISPLAY_SUGGESTIONS = 5;

function useFocusSearchOnKeyPress(
  inputRef: React.RefObject<HTMLInputElement | null>,
  value: string,
  setValue: (value: string) => void,
  setPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>,
) {
  useEffect(() => {
    function handleKeyPress(e: KeyboardEvent) {
      if (!inputRef.current) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.code === "KeyK") {
        e.preventDefault();
        inputRef.current.focus();
        // Move the cursor to the end of the input field, so you can continue typing
        const length = inputRef.current.value.length;
        inputRef.current.setSelectionRange(length, length);
        setPopoverOpen(true);
      }
      if (e.code === "Escape" && e.target == inputRef.current && value !== "") {
        e.preventDefault();
        inputRef.current.blur();
        setValue("");
      }
    }

    document.addEventListener("keydown", handleKeyPress);
    return () => {
      document.removeEventListener("keydown", handleKeyPress);
    };
  }, [inputRef, value, setValue, setPopoverOpen]);
}

interface SearchInputProps extends React.HTMLAttributes<HTMLInputElement> {
  loading?: boolean;
  listId?: string;
}

const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, listId, ...props }, ref) => {
    const { t } = useTranslation();
    const {
      debounceSearch,
      searchQuery,
      doSearch,
      parsedSearchQuery,
      isInSearchPage,
    } = useDoBookmarkSearch();

    const { addTerm, history } = useSearchHistory({
      getItem: (k: string) => localStorage.getItem(k),
      setItem: (k: string, v: string) => localStorage.setItem(k, v),
      removeItem: (k: string) => localStorage.removeItem(k),
    });

    const [value, setValue] = useState(searchQuery);
    const [autocompleteQuery, setAutocompleteQuery] = useState("");
    const [isPopoverOpen, setIsPopoverOpen] = useState(false);
    const [newNestedListModalOpen, setNewNestedListModalOpen] = useState(false);

    const inputRef = useRef<HTMLInputElement>(null);
    const isHistorySelected = useRef(false);
    const isComposing = useRef(false);

    const debouncedAutocompleteQuery = useDebounce(autocompleteQuery, 200);

    // Update the placeholder based on context
    const placeholder = listId 
      ? t("search.searchInList", "Search in list...")
      : t("common.search", "Search bookmarks...");

    // Fetch autocomplete suggestions
    const { data: autocompleteData, isLoading: isAutocompleteLoading } = 
      api.bookmarks.searchAutocomplete.useQuery(
        {
          query: debouncedAutocompleteQuery,
          limit: 5,
          listId,
        },
        {
          enabled: debouncedAutocompleteQuery.length >= 2,
        }
      );

    const handleValueChange = useCallback(
      (newValue: string) => {
        setValue(newValue);
        setAutocompleteQuery(newValue);
        // Only trigger debounced search if not in IME composition mode
        if (!isComposing.current) {
          debounceSearch(newValue);
        }
        isHistorySelected.current = false;
      },
      [debounceSearch],
    );

    const handleCompositionStart = useCallback(() => {
      isComposing.current = true;
    }, []);

    const handleCompositionEnd = useCallback(
      (e: React.CompositionEvent<HTMLInputElement>) => {
        isComposing.current = false;
        // Trigger search with the final composed value
        const target = e.target as HTMLInputElement;
        debounceSearch(target.value);
      },
      [debounceSearch],
    );

    // Combine history and autocomplete suggestions
    const suggestions = useMemo(() => {
      if (value.trim() === "") {
        // Show recent items when not typing
        return {
          type: 'history' as const,
          items: history.slice(0, MAX_DISPLAY_SUGGESTIONS).map(term => ({ type: 'history', value: term }))
        };
      } else {
        // Show autocomplete results when typing
        if (autocompleteData?.suggestions && autocompleteData.suggestions.length > 0) {
          return {
            type: 'autocomplete' as const,
            items: autocompleteData.suggestions.map(item => ({ type: 'autocomplete', ...item }))
          };
        } else {
          // Fall back to filtered history
          return {
            type: 'history' as const,
            items: history
              .filter((item) => item.toLowerCase().includes(value.toLowerCase()))
              .slice(0, MAX_DISPLAY_SUGGESTIONS)
              .map(term => ({ type: 'history', value: term }))
          };
        }
      }
    }, [history, value, autocompleteData]);

    const isPopoverVisible = isPopoverOpen && (
      (suggestions.type === 'history' && suggestions.items.length > 0) ||
      (suggestions.type === 'autocomplete' && suggestions.items.length > 0)
    );

    const handleHistorySelect = useCallback(
      (term: string) => {
        isHistorySelected.current = true;
        setValue(term);
        doSearch(term);
        addTerm(term);
        setIsPopoverOpen(false);
        inputRef.current?.blur();
      },
      [doSearch, addTerm],
    );

    const handleBookmarkSelect = useCallback((bookmarkId: string) => {
      // Navigate to the bookmark
      window.location.href = `/dashboard/bookmarks/${bookmarkId}`;
      setIsPopoverOpen(false);
      inputRef.current?.blur();
    }, []);

    const handleCommandKeyDown = useCallback((e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        const selectedItem = document.querySelector(
          '[cmdk-item][data-selected="true"]',
        );
        const isPlaceholderSelected =
          selectedItem?.getAttribute("data-value") === "-";
        if (!selectedItem || isPlaceholderSelected) {
          e.preventDefault();
          setIsPopoverOpen(false);
          inputRef.current?.blur();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        setIsPopoverOpen(false);
        inputRef.current?.blur();
      }
    }, []);

    useFocusSearchOnKeyPress(inputRef, value, setValue, setIsPopoverOpen);
    useImperativeHandle(ref, () => inputRef.current!);

    useEffect(() => {
      if (!isInSearchPage) {
        setValue("");
        setAutocompleteQuery("");
      }
    }, [isInSearchPage]);

    const handleFocus = useCallback(() => {
      setIsPopoverOpen(true);
    }, []);

    const handleBlur = useCallback(() => {
      // Only add to history if it wasn't a history selection
      if (value && !isHistorySelected.current) {
        addTerm(value);
      }

      // Reset the flag
      isHistorySelected.current = false;
      setIsPopoverOpen(false);
    }, [value, addTerm]);

    return (
      <div className={cn("relative flex-1", className)}>
        <EditListModal
          open={newNestedListModalOpen}
          setOpen={setNewNestedListModalOpen}
          prefill={{
            type: "smart",
            query: value,
          }}
        />
        <Link
          href="https://docs.karakeep.app/Guides/search-query-language"
          target="_blank"
          className="-translate-1/2 absolute right-1.5 top-2 z-50 stroke-foreground px-0.5"
        >
          <QueryExplainerTooltip parsedSearchQuery={parsedSearchQuery} />
        </Link>
        {parsedSearchQuery.result === "full" &&
          parsedSearchQuery.text.length == 0 && (
            <Button
              onClick={() => setNewNestedListModalOpen(true)}
              size="none"
              variant="secondary"
              className="absolute right-10 top-2 z-50 px-2 py-1 text-xs"
            >
              {t("actions.save")}
            </Button>
          )}
        <Command
          shouldFilter={false}
          className="relative rounded-md bg-transparent"
          onKeyDown={handleCommandKeyDown}
        >
          <Popover open={isPopoverVisible}>
            <PopoverTrigger asChild>
              <div className="relative">
                <CommandInput
                  ref={inputRef}
                  placeholder={placeholder}
                  value={value}
                  onValueChange={handleValueChange}
                  onCompositionStart={handleCompositionStart}
                  onCompositionEnd={handleCompositionEnd}
                  onFocus={handleFocus}
                  onBlur={handleBlur}
                  className={cn("h-10", className)}
                  {...props}
                />
              </div>
            </PopoverTrigger>
            <PopoverContent
              className="w-[--radix-popover-trigger-width] p-0"
              onOpenAutoFocus={(e) => e.preventDefault()}
              onCloseAutoFocus={(e) => e.preventDefault()}
            >
              <CommandList>
                <CommandGroup
                  heading={suggestions.type === 'history' ? t("search.history", "Recent Searches") : t("search.suggestions", "Bookmarks")}
                  className="max-h-60 overflow-y-auto"
                >
                  {/* prevent cmdk auto select the first suggestion -> https://github.com/pacocoursey/cmdk/issues/171*/}
                  <CommandItem value="-" className="hidden" />
                  
                  {suggestions.type === 'history' ? (
                    (suggestions.items as Array<{ type: 'history', value: string }>).map((item) => (
                      <CommandItem
                        key={item.value}
                        value={item.value}
                        onSelect={() => handleHistorySelect(item.value)}
                        onMouseDown={() => {
                          isHistorySelected.current = true;
                        }}
                        className="cursor-pointer"
                      >
                        <History className="mr-2 h-4 w-4" />
                        <span>{item.value}</span>
                      </CommandItem>
                    ))
                  ) : (
                    (suggestions.items as Array<{ type: 'autocomplete', id: string, title: string | null, url: string | null }>).map((item) => (
                      <CommandItem
                        key={item.id}
                        value={item.title || item.url || item.id}
                        onSelect={() => handleBookmarkSelect(item.id)}
                        className="cursor-pointer"
                      >
                        <Globe className="mr-2 h-4 w-4" />
                        <div className="flex flex-col">
                          <span className="font-medium">{item.title || item.url || 'Untitled'}</span>
                          {item.url && (
                            <span className="text-xs text-muted-foreground truncate">
                              {item.url}
                            </span>
                          )}
                        </div>
                      </CommandItem>
                    ))
                  )}
                </CommandGroup>
                
                {/* Loading state */}
                {isAutocompleteLoading && suggestions.type === 'autocomplete' && (
                  <div className="p-2 text-center text-sm text-muted-foreground">
                    {t("search.searching", "Searching...")}
                  </div>
                )}
                
                {/* No results state */}
                {!isAutocompleteLoading && value.trim() && suggestions.items.length === 0 && (
                  <div className="p-4 text-center text-sm text-muted-foreground">
                    {t("search.noResults", "No bookmarks found")}
                  </div>
                )}
              </CommandList>
            </PopoverContent>
          </Popover>
        </Command>
      </div>
    );
  }
);
SearchInput.displayName = "SearchInput";

export { SearchInput };