import { useState, useMemo } from "react";
import LoadingSpinner from "@/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Brain, Folder, Plus, Search, Check } from "lucide-react";

import { useBookmarkLists } from "@karakeep/shared-react/hooks/lists";
import { ZBookmarkList } from "@karakeep/shared/types/lists";

interface BookmarkListSelectorProps {
  className?: string;
  value?: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  hideSubtreeOf?: string;
  hideBookmarkIds?: string[];
  listTypes?: ZBookmarkList["type"][];
  onNewListClick?: () => void;
}

export function BookmarkListSelector({
  value,
  onChange,
  hideSubtreeOf,
  hideBookmarkIds = [],
  placeholder = "Select a list",
  className,
  listTypes = ["manual", "smart"],
  onNewListClick,
}: BookmarkListSelectorProps) {
  const [search, setSearch] = useState("");
  const { data, isPending: isFetchingListsPending } = useBookmarkLists();
  let { allPaths } = data ?? {};

  if (isFetchingListsPending) {
    return <LoadingSpinner />;
  }

  // Filter lists based on props
  allPaths = allPaths?.filter((path) => {
    if (hideBookmarkIds.includes(path[path.length - 1].id)) {
      return false;
    }
    if (!listTypes.includes(path[path.length - 1].type)) {
      return false;
    }
    if (!hideSubtreeOf) {
      return true;
    }
    return !path.map((p) => p.id).includes(hideSubtreeOf);
  });

  // Filter by search
  const filteredPaths = useMemo(() => {
    if (!search) return allPaths;
    
    return allPaths?.filter(path => 
      path.some(p => 
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.icon && p.icon.includes(search))
      )
    );
  }, [allPaths, search]);

  const getListIcon = (list: ZBookmarkList) => {
    if (list.type === "smart") {
      return <Brain className="mr-2 h-4 w-4 flex-shrink-0" />;
    }
    return list.icon ? (
      <span className="mr-2">{list.icon}</span>
    ) : (
      <Folder className="mr-2 h-4 w-4 flex-shrink-0" />
    );
  };

  const selectedListPath = allPaths?.find(
    (path) => path[path.length - 1].id === value,
  );

  // Handle the special "new-list" value
  const handleValueChange = (newValue: string) => {
    if (newValue === "new-list") {
      if (onNewListClick) {
        onNewListClick();
      }
    } else {
      onChange(newValue);
    }
  };

  // Custom SelectContent with search functionality
  const CustomSelectContent = ({ children }: { children?: React.ReactNode }) => (
    <SelectContent 
      className="p-0" 
      style={{ 
        maxHeight: '250px', // Reduced from 400px
        overflow: 'hidden'
      }}
    >
      {/* Search input - made smaller */}
      <div className="p-1.5 border-b sticky top-0 bg-popover z-10">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search lists..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-7 h-8 text-sm" // Reduced height
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      </div>

      {/* List items - reduced height significantly */}
      <div 
        className="overflow-y-auto p-1"
        style={{ 
          maxHeight: '150px', // Reduced from 320px
          minHeight: '40px' // Ensure minimum height
        }}
      >
        {filteredPaths?.length === 0 ? (
          <div className="py-4 text-center text-sm text-muted-foreground">
            {allPaths?.length === 0
              ? "You don't currently have any lists."
              : "No lists found."}
          </div>
        ) : (
          filteredPaths?.map((path) => {
            const l = path[path.length - 1];
            const icon = getListIcon(l);
            const displayName = path.map((p) => p.name).join(" / ");
            
            return (
              <SelectItem 
                key={l.id} 
                value={l.id}
                className="relative cursor-pointer py-1.5 text-sm" // Reduced padding and font size
              >
                <div className="flex items-center">
                  <Check
                    className={cn(
                      "mr-1.5 h-3.5 w-3.5 flex-shrink-0", // Reduced size
                      value === l.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {icon}
                  <span className="ml-1.5 truncate flex-1">{displayName}</span>
                </div>
              </SelectItem>
            );
          })
        )}
      </div>

      {/* New List option - made smaller */}
      {onNewListClick && filteredPaths && filteredPaths.length > 0 && (
        <>
          <div className="border-t mx-2" />
          <div
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onNewListClick();
            }}
            className="relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none hover:bg-accent hover:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-muted-foreground hover:text-foreground mx-2 mb-1"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            <span>New List...</span>
          </div>
        </>
      )}
    </SelectContent>
  );

  return (
    <div className="space-y-2">
      <Select
        value={value || ""}
        onValueChange={handleValueChange}
      >
        <SelectTrigger className={cn("h-10 w-full", className)}> {/* Reduced height */}
          <SelectValue placeholder={placeholder}>
            {selectedListPath && (
              <div className="flex items-center overflow-hidden">
                {getListIcon(selectedListPath[selectedListPath.length - 1])}
                <span className="ml-2 truncate text-sm">
                  {selectedListPath.map((p) => p.name).join(" / ")}
                </span>
              </div>
            )}
          </SelectValue>
        </SelectTrigger>
        <CustomSelectContent />
      </Select>
    </div>
  );
}