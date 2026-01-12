// apps\web\components\dashboard\sidebar\AllLists.tsx
"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SidebarItem from "@/components/shared/sidebar/SidebarItem";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CollapsibleTriggerTriangle } from "@/components/ui/collapsible";
import { useTranslation } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { CirclePlus, MoreHorizontal, Brain, Folder } from "lucide-react";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import { ZBookmarkListTreeNode } from "@karakeep/shared/utils/listUtils";

import { CollapsibleBookmarkLists } from "../lists/CollapsibleBookmarkLists";
import { EditListModal } from "../lists/EditListModal_old";
import { ListOptions } from "../lists/ListOptions";

export default function AllLists({
  initialData,
}: {
  initialData: { lists: ZBookmarkList[] };
}) {
  const { t } = useTranslation();
  const pathName = usePathname();
  const isNodeOpen = useCallback(
    (node: ZBookmarkListTreeNode) => pathName.includes(node.item.id),
    [pathName],
  );

  const [selectedListId, setSelectedListId] = useState<string | null>(null);

  const getListIcon = (list: ZBookmarkList) => {
    if (list.type === "smart") {
      return <Brain size={16} />;
    }
    return list.icon ? (
      <span className="text-lg">{list.icon}</span>
    ) : (
      <Folder size={16} />
    );
  };

  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex justify-between pb-1 font-bold">
        <p>Lists</p>
        <EditListModal>
          <Link href="#">
            <CirclePlus className="mr-2 size-5" strokeWidth={1.5} />
          </Link>
        </EditListModal>
      </div>
      
      {/* All Lists link */}
      <SidebarItem
        logo={<span className="text-lg">📋</span>}
        name={t("lists.all_lists")}
        path={`/dashboard/lists`}
        linkClassName="py-1"
        className="px-0"
      />
      
      {/* Favorites link */}
      <SidebarItem
        logo={<span className="text-lg">⭐️</span>}
        name={t("lists.favourites")}
        path={`/dashboard/favourites`}
        linkClassName="py-1"
        className="px-0"
      />
      
      {/* Lists - auto-expanding based on content */}
      <CollapsibleBookmarkLists
        initialData={initialData.lists}
        isOpenFunc={isNodeOpen}
        render={({ item: node, level, open, numBookmarks }) => (
          <SidebarItem
            collapseButton={
              node.children.length > 0 && (
                <CollapsibleTriggerTriangle
                  className="absolute left-0.5 top-1/2 size-2 -translate-y-1/2"
                  open={open}
                />
              )
            }
            logo={
              <span className="flex">
                {getListIcon(node.item)}
              </span>
            }
            name={node.item.name}
            path={`/dashboard/lists/${node.item.id}`}
            className="group px-0"
            right={
              <ListOptions
                onOpenChange={(open) => {
                  if (open) {
                    setSelectedListId(node.item.id);
                  } else {
                    setSelectedListId(null);
                  }
                }}
                list={node.item}
              >
                <Button size="none" variant="ghost" className="relative">
                  <MoreHorizontal
                    className={cn(
                      "absolute inset-0 m-auto size-4 opacity-0 transition-opacity duration-100 group-hover:opacity-100",
                      selectedListId == node.item.id
                        ? "opacity-100"
                        : "opacity-0",
                    )}
                  />

                  <Badge
                    variant="outline"
                    className={cn(
                      "font-normal opacity-100 transition-opacity duration-100 group-hover:opacity-0",
                      selectedListId == node.item.id ||
                        numBookmarks === undefined
                        ? "opacity-0"
                        : "opacity-100",
                    )}
                  >
                    {numBookmarks}
                  </Badge>
                </Button>
              </ListOptions>
            }
            linkClassName="py-1"
            style={{ marginLeft: `${level * 1}rem` }}
          />
        )}
      />
    </div>
  );
}