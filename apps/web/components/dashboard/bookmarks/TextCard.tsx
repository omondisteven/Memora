// apps\web\components\dashboard\bookmarks\TextCard.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Share2 } from "lucide-react";

import { BookmarkMarkdownComponent } from "@/components/dashboard/bookmarks/BookmarkMarkdownComponent";
import { bookmarkLayoutSwitch } from "@/lib/userLocalSettings/bookmarksLayout";
import { cn } from "@/lib/utils";

import type { ZBookmarkTypeText } from "@karakeep/shared/types/bookmarks";
import { getAssetUrl } from "@karakeep/shared/utils/assetUtils";
import { getSourceUrl } from "@karakeep/shared/utils/bookmarkUtils";

import { BookmarkLayoutAdaptingCard } from "./BookmarkLayoutAdaptingCard";
import FooterLinkURL from "./FooterLinkURL";

/* ---------------------------------- */
/* Share Button */
/* ---------------------------------- */
function ShareButton({ title, url }: { title: string; url: string }) {
  const onShare = async () => {
    if (navigator.share) {
      await navigator.share({ title, url });
    }
  };

  return (
    <button
      onClick={onShare}
      title="Share"
      className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <Share2 size={16} />
    </button>
  );
}

/* ---------------------------------- */
/* Main */
/* ---------------------------------- */
export default function TextCard({
  bookmark,
  lists = [],
  className,
}: {
  bookmark: ZBookmarkTypeText;
  lists?: { id: string; name: string }[];
  className?: string;
}) {
  const banner = bookmark.assets.find((a) => a.assetType === "bannerImage");

  const shareUrl =
    getSourceUrl(bookmark) ??
    `${location.origin}/dashboard/preview/${bookmark.id}`;

  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);

  const textRef = useRef<HTMLDivElement>(null);

  /* ---------------------------------- */
  /* Detect real overflow (3 lines) */
  /* ---------------------------------- */
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;

    const isOverflowing = el.scrollHeight > el.clientHeight + 2;
    setCanExpand(isOverflowing);
  }, [bookmark]);


  return (
    <BookmarkLayoutAdaptingCard
      bookmark={bookmark}
      wrapTags={true}
      className={className}
      title={
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-medium leading-snug">
            {bookmark.title ?? "Note"}
          </h3>
          <ShareButton title={bookmark.title ?? "Note"} url={shareUrl} />
        </div>
      }
      content={
        <div className="space-y-2">
          {/* TEXT (markdown-safe clamp) */}
          <div
            ref={textRef}
            className={cn(
              "relative text-sm leading-relaxed transition-[max-height]",
              expanded
                ? "max-h-none"
                : "max-h-[4.5em] overflow-hidden", // ≈ 3 lines
            )}
          >
            <BookmarkMarkdownComponent readOnly>
              {bookmark}
            </BookmarkMarkdownComponent>

            {/* Fade overlay when collapsed */}
            {!expanded && canExpand && (
              <div className="pointer-events-none absolute bottom-0 left-0 h-6 w-full bg-gradient-to-t from-background to-transparent" />
            )}
          </div>

          {/* Show more / less */}
          {canExpand && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="text-xs text-muted-foreground hover:underline"
            >
              {expanded ? "Show less" : "Show more…"}
            </button>
          )}
        </div>
      }

      footer={
        getSourceUrl(bookmark) && (
          <FooterLinkURL url={getSourceUrl(bookmark)} />
        )
      }
      image={(layout, className) =>
        bookmarkLayoutSwitch(layout, {
          grid: null,
          masonry: null,
          compact: null,
          list: banner ? (
            <div className="relative size-full flex-1">
              <Link href={`/dashboard/preview/${bookmark.id}`}>
                <Image
                  alt="card banner"
                  fill
                  className={cn("flex-1", className)}
                  src={getAssetUrl(banner.id)}
                />
              </Link>
            </div>
          ) : (
            <div
              className={cn(
                "flex size-full items-center justify-center bg-accent text-xs text-muted-foreground",
                className,
              )}
            >
              Note
            </div>
          ),
        })
      }
    />
  );
}
