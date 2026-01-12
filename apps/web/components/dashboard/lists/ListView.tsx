// apps/web/components/dashboard/lists/ListView.tsx
"use client";

import { notFound } from "next/navigation";

import Bookmarks from "@/components/dashboard/bookmarks/Bookmarks";
import { api } from "@/lib/trpc";

export default function ListView({ listId }: { listId: string }) {
  const { data, isLoading } = api.lists.get.useQuery(
    { listId }, // ✅ MUST be listId
    { retry: false },
  );

  if (isLoading) {
    return <div className="p-4 text-sm text-muted-foreground">Loading…</div>;
  }

  if (!data) {
    notFound();
  }

  return (
    <div className="p-4">
      <h1 className="mb-4 text-xl font-semibold">
        {data.icon} {data.name}
      </h1>

      <Bookmarks
        query={{ listId }}   // ✅ bookmarks filtered by list
        showEditorCard
      />
    </div>
  );
}
