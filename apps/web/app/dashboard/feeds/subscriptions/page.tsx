import React from "react";
import { Rss, List } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { api } from "@/server/api/client";

import type { ZFeed } from "@karakeep/shared/types/feeds";

export default async function SubscriptionsPage() {
  // Fetch all RSS feeds for the current user
  let feedsResponse;
  try {
    feedsResponse = await api.feeds.list();
  } catch (error) {
    console.error("Error fetching feeds:", error);
    feedsResponse = { feeds: [] };
  }
  
  const feeds: ZFeed[] = feedsResponse?.feeds || [];
  
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <List size={24} /> {/* Using List icon here */}
        <h1 className="text-2xl font-semibold">Subscriptions</h1>
      </div>
      
      <div className="text-sm text-muted-foreground">
        Your subscribed RSS feeds are listed below.
      </div>
      
      <Separator />
      
      {/* Show only the individual feeds list */}
      {feeds.length > 0 ? (
        <div className="mt-4">
          <h2 className="text-lg font-medium mb-4">Your Subscriptions ({feeds.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {feeds.map((feed) => (
              <a
                key={feed.id}
                href={`/dashboard/feeds/${feed.id}`}
                className="p-4 rounded-lg border hover:bg-accent transition-colors block"
              >
                <div className="font-medium">{feed.name}</div>
                
                {/* Show feed URL */}
                {feed.url && (
                  <div className="text-xs text-muted-foreground mt-2 truncate">
                    {feed.url}
                  </div>
                )}
                
                {/* Status indicator */}
                <div className="flex items-center gap-2 mt-2">
                  <div 
                    className={`w-2 h-2 rounded-full ${
                      feed.enabled ? 'bg-green-500' : 'bg-gray-400'
                    }`}
                  />
                  <span className="text-xs text-muted-foreground">
                    {feed.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                
                {/* Last fetched status */}
                {feed.lastFetchedAt && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Last updated: {new Date(feed.lastFetchedAt).toLocaleDateString()}
                  </div>
                )}
                
                {/* Last fetch status */}
                {feed.lastFetchedStatus && (
                  <div className={`text-xs mt-1 ${
                    feed.lastFetchedStatus === 'success' ? 'text-green-600' :
                    feed.lastFetchedStatus === 'failure' ? 'text-red-600' :
                    'text-yellow-600'
                  }`}>
                    Status: {feed.lastFetchedStatus}
                  </div>
                )}
                
                {/* Import tags setting */}
                <div className="text-xs text-muted-foreground mt-1">
                  {feed.importTags ? 'Tags imported' : 'No tag import'}
                </div>
              </a>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-6 text-center py-12 text-muted-foreground border rounded-lg">
          <List className="w-16 h-16 mx-auto mb-4 opacity-20" />
          <p className="text-lg">No RSS feeds subscribed yet.</p>
          <p className="text-sm mt-2">Subscribe to feeds to see them here.</p>
        </div>
      )}
    </div>
  );
}