// apps\web\components\dashboard\sidebar\AllFeeds.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import SidebarItem from "@/components/shared/sidebar/SidebarItem";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/lib/i18n/client";
import { Rss, List } from "lucide-react"; // Added List icon

import type { ZFeed } from "@karakeep/shared/types/feeds";

interface AllFeedsProps {
  initialData: { feeds: ZFeed[] };
}

export default function AllFeeds({ initialData }: AllFeedsProps) {
  const { t } = useTranslation();
  const pathName = usePathname();

  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex justify-between pb-1 font-bold">
        <p>RSS Feeds</p>
      </div>

      {/* "All Feeds" link - Using List icon instead of Rss */}
      <SidebarItem
        logo={<List className="size-4" />} 
        name="Subscriptions - Home"
        path={`/dashboard/feeds/subscriptions`} 
        linkClassName="py-1"
        className="px-0"
        right={
          <Badge variant="outline" className="font-normal">
            {initialData.feeds.length}
          </Badge>
        }
      />

      {/* Individual feeds - auto-expanding based on content */}
      {initialData.feeds.map((feed) => {
        const isActive = pathName.includes(`/dashboard/feeds/${feed.id}`);
        
        return (
          <SidebarItem
            key={feed.id}
            logo={
              <div className="relative">
                <Rss className="size-4" /> {/* Keep Rss for individual feeds */}
                {feed.enabled && (
                  <div className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-green-500" />
                )}
              </div>
            }
            name={feed.name}
            path={`/dashboard/feeds/${feed.id}`}
            className="px-0"
            linkClassName="py-1"
            style={{ marginLeft: "1rem" }}
          />
        );
      })}

      {/* Empty state */}
      {initialData.feeds.length === 0 && (
        <div className="px-0 py-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-2" style={{ marginLeft: "1rem" }}>
            <Rss className="size-3" />
            <span>No feeds subscribed</span>
          </div>
        </div>
      )}
    </div>
  );
}