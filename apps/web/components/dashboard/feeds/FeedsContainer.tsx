import React from "react";
import { Rss } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import Bookmarks from "@/components/dashboard/bookmarks/Bookmarks";

export default async function FeedsContainer() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Rss size={24} />
        <h1 className="text-2xl font-semibold">RSS Feeds</h1>
      </div>
      
      <div className="text-sm text-muted-foreground">
        Your subscribed RSS feeds will appear here as they update.
      </div>
      
      <Separator />
      
      {/* Display bookmarks from RSS feeds (don't exclude them here) */}
      <Bookmarks
        query={{ archived: false }}
        showDivider={false}
        showEditorCard={false}
        excludeRssFeeds={false} // Important: Show RSS feeds here
      />
    </div>
  );
}