// apps/web/components/dashboard/bookmarks/LinkCard.tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { api } from "@/lib/trpc";
import {
  Share2,
  Store,
  Tag,
  Package,
  CheckCircle,
  AlertCircle,
  Globe,
  Play,
  FileText,   // 🆕 NEW
  X           // 🆕 NEW
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useUserSettings } from "@/lib/userSettings";

import type { ZBookmarkTypeLink } from "@karakeep/shared/types/bookmarks";
import {
  getBookmarkLinkImageUrl,
  getBookmarkTitle,
  getSourceUrl,
  isBookmarkStillCrawling,
} from "@karakeep/shared/utils/bookmarkUtils";

import { BookmarkLayoutAdaptingCard } from "./BookmarkLayoutAdaptingCard";
import FooterLinkURL from "./FooterLinkURL";
import VideoTranscriptDialog from "@/components/videos/VideoTranscriptDialog";
import { RotateCw, Loader2 } from "lucide-react";
import { useRecrawlBookmark } from "@karakeep/shared-react/hooks/bookmarks";
import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";

/* ---------------------------------- */
/* Video URL detector helper */
/* ---------------------------------- */
function isVideoLink(url: string): boolean {
  const urlLower = url.toLowerCase();

  const videoPlatforms = [
    "facebook.com/share/v/",
    "facebook.com/watch",
    "youtube.com/watch",
    "youtu.be/",
    "vimeo.com/",
    "tiktok.com/",
    "instagram.com/reel/",
    "instagram.com/p/",
    "twitch.tv/",
    "dailymotion.com/",
    ".mp4",
    ".mov",
    ".avi",
    ".mkv",
    ".webm",
    ".m3u8",
    ".m4v",
    ".wmv",
    ".flv",
    "video/",
    "watch?v=",
  ];

  return videoPlatforms.some((p) => urlLower.includes(p));
}

/* ---------------------------------- */
/* Video transcription modal (NEW) */
/* ---------------------------------- */
function VideoTranscriptModal({
  open,
  onClose,
  bookmarkId,
}: {
  open: boolean;
  onClose: () => void;
  bookmarkId: string;
}) {
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState<string | null>(null);

  if (!open) return null;

  const fetchTranscript = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/videos/${bookmarkId}/transcript`);
      const data = await res.json();
      setText(data.text ?? "No transcript available.");
    } catch {
      setText("Failed to load transcript.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-2xl rounded-lg bg-background shadow-xl">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="text-sm font-semibold">Video Transcript</h3>
          <button onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto px-4 py-3 text-sm">
          {loading && <p className="text-muted-foreground">Transcribing…</p>}
          {!loading && !text && (
            <button
              onClick={fetchTranscript}
              className="rounded-md bg-primary px-3 py-2 text-primary-foreground text-sm"
            >
              Generate transcript
            </button>
          )}
          {text && (
            <pre className="whitespace-pre-wrap select-text font-sans">
              {text}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------- */
/* Centered Play Video Button on Image */
/* ---------------------------------- */
function VideoPlayOverlay({ bookmark }: { bookmark: ZBookmarkTypeLink }) {
  const { url } = bookmark.content;
  if (!isVideoLink(url)) return null;

  const handlePlayVideo = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 transition-colors">
      <button
        onClick={handlePlayVideo}
        className="flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-lg"
      >
        <Play size={18} />
        Play
      </button>
    </div>
  );
}

/* ---------------------------------- */
/* Share helper */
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
      className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <Share2 size={16} />
    </button>
  );
}

/* ---------------------------------- */
/* Detect if page is a product page */
/* ---------------------------------- */
function useIsProductPage(bookmark: ZBookmarkTypeLink) {
  const link = bookmark.content;
  
  // First check if we have explicit product data
  if (link.isProductPage || link.price) return true;
  
  // Then check URL and content patterns
  if (!link.title && !link.description) return false;
  
  const text = (link.title + ' ' + (link.description || '')).toLowerCase();
  const url = link.url.toLowerCase();
  
  const productIndicators = [
    'buy', 'price', '$', '€', '£', 'sale', 'deal', 'discount',
    'add to cart', 'add to basket', 'shop', 'product', 'item',
    '/p/', '/product/', '/dp/', '/item/', '/shop/', '/buy/'
  ];
  
  return productIndicators.some(indicator => 
    text.includes(indicator) || url.includes(indicator)
  );
}

/* ---------------------------------- */
/* Non-Product Display (Publisher Prominent) */
/* ---------------------------------- */
function NonProductDisplay({ bookmark }: { bookmark: ZBookmarkTypeLink }) {
  const link = bookmark.content;
  const parsedUrl = new URL(link.url);
  
  if (!link.publisher) return null;
  
  return (
    <div className="space-y-2">
      {/* Publisher as prominent title for non-product pages */}
      <Link
        href={link.url}
        target="_blank"
        rel="noreferrer"
        className="block text-base font-medium leading-tight hover:underline"
      >
        <div className="flex items-center gap-2">
          <Store size={14} className="text-muted-foreground shrink-0" />
          <span>{link.publisher}</span>
        </div>
      </Link>
      
      {/* Original title as secondary/subtitle */}
      {link.title && link.title !== link.publisher && (
        <div className="text-sm text-muted-foreground pl-6">
          {link.title}
        </div>
      )}
      
      {/* Website domain */}
      <div className="flex items-center gap-1 text-xs text-muted-foreground pl-6">
        <Globe size={10} className="shrink-0" />
        <span>{parsedUrl.hostname.replace('www.', '')}</span>
      </div>
    </div>
  );
}

/* ---------------------------------- */
/* Product Display (Title Prominent) */
/* ---------------------------------- */
function ProductDisplay({ bookmark }: { bookmark: ZBookmarkTypeLink }) {
  const link = bookmark.content;
  const parsedUrl = new URL(link.url);
  
  // Format price display
  const formatPrice = (price: string) => {
    if (!price) return '';
    const numericPrice = price.replace(/[^\d.]/g, '');
    if (numericPrice.includes('.')) {
      const [whole, decimal] = numericPrice.split('.');
      return `${whole}.${decimal.padEnd(2, '0').slice(0, 2)}`;
    }
    return `${numericPrice}.00`;
  };
  
  // Calculate discount percentage
  const calculateDiscount = (originalPrice: string, salePrice: string): string => {
    const original = parseFloat(originalPrice.replace(/[^\d.]/g, ''));
    const sale = parseFloat(salePrice.replace(/[^\d.]/g, ''));
    
    if (original <= 0 || sale >= original) return '0';
    const discount = ((original - sale) / original) * 100;
    return Math.round(discount).toString();
  };
  
  return (
    <div className="space-y-2">
      {/* Title remains prominent for product pages */}
      <Link
        href={link.url}
        target="_blank"
        rel="noreferrer"
        className="block text-base font-medium leading-tight hover:underline"
      >
        {getBookmarkTitle(bookmark) ?? parsedUrl.host}
      </Link>
      
      {/* Product metadata right below title */}
      <div className="space-y-1.5">
        {/* Seller (not publisher) */}
        {link.publisher && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Store size={12} className="shrink-0" />
            <span className="font-medium">Seller:</span>
            <span className="truncate">{link.publisher}</span>
          </div>
        )}
        
        {/* Price */}
        {link.price && (
          <div className="flex items-center gap-1">
            <div className="flex items-baseline gap-1">
              <Tag size={14} className="text-green-600 dark:text-green-400 shrink-0" />
              <span className="text-lg font-bold text-green-700 dark:text-green-300">
                {link.currency || '$'}{formatPrice(link.price)}
              </span>
              {link.originalPrice && (
                <span className="ml-1 text-sm text-muted-foreground line-through">
                  {link.currency || '$'}{formatPrice(link.originalPrice)}
                </span>
              )}
            </div>
            
            {link.originalPrice && link.price && (
              <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-900 dark:text-red-200">
                Save {calculateDiscount(link.originalPrice, link.price)}%
              </span>
            )}
          </div>
        )}
        
        {/* Availability */}
        {link.availability && (
          <div className={`flex items-center gap-1 text-xs ${
            link.availability.toLowerCase().includes('instock') 
              ? 'text-green-600' 
              : 'text-amber-600'
          }`}>
            {link.availability.toLowerCase().includes('instock') ? (
              <CheckCircle size={12} className="shrink-0" />
            ) : (
              <AlertCircle size={12} className="shrink-0" />
            )}
            <span>
              {link.availability.toLowerCase().includes('instock') 
                ? 'In Stock' 
                : link.availability.replace(/https?:\/\/schema\.org\//, '')}
            </span>
          </div>
        )}
        
        {/* Brand */}
        {link.brand && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Package size={12} className="shrink-0" />
            <span className="font-medium">Brand:</span>
            <span>{link.brand}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------- */
/* Main Title/Description Component */
/* ---------------------------------- */
function LinkTitleAndDescription({
  bookmark,
}: {
  bookmark: ZBookmarkTypeLink;
}) {
  const isProductPage = useIsProductPage(bookmark);
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="space-y-3">
      {/* Conditional rendering based on page type */}
      {isProductPage ? (
        <ProductDisplay bookmark={bookmark} />
      ) : (
        <NonProductDisplay bookmark={bookmark} />
      )}
      
      {/* Summary/Description (common to both) */}
      {bookmark.summary && (
        <p
          className={cn(
            "text-sm text-muted-foreground cursor-pointer",
            expanded ? "" : "line-clamp-2",
          )}
          onClick={() => setExpanded((v) => !v)}
        >
          {bookmark.summary}
        </p>
      )}
    </div>
  );
}

/* ---------------------------------- */
/* Image with Video Overlay */
/* ---------------------------------- */
function LinkImage({
  bookmark,
  className,
}: {
  bookmark: ZBookmarkTypeLink;
  className?: string;
}) {
  const userSettings = useUserSettings();
  const link = bookmark.content;
  const isVideo = isVideoLink(link.url);

  const imageDetails = getBookmarkLinkImageUrl(link);

  let src = "/blur.avif";
  let unoptimized = false;

  if (!isBookmarkStillCrawling(bookmark) && imageDetails) {
    src = imageDetails.url;
    unoptimized = !imageDetails.localAsset;
  }

  const onClickUrl = userSettings.bookmarkClickAction === "expand_bookmark_preview"
    ? `/dashboard/preview/${bookmark.id}`
    : link.url;

  const urlTarget = userSettings.bookmarkClickAction === "open_original_link"
    ? "_blank"
    : "_self";

  return (
    <Link
      href={onClickUrl}
      target={urlTarget}
      rel="noreferrer"
      className={`group relative block ${className}`}
    >
      <div className="relative size-full">
        <Image 
          fill 
          src={src} 
          alt="card banner" 
          unoptimized={unoptimized} 
          className="object-cover"
        />
        {/* Centered Play Video button overlay (appears on hover) */}
        {isVideo && <VideoPlayOverlay bookmark={bookmark} />}
      </div>
    </Link>
  );
}

function RefetchButton({
  bookmarkId,
  disabled,
}: {
  bookmarkId: string;
  disabled?: boolean;
}) {
  const recrawl = useRecrawlBookmark();

  const isLoading = recrawl.isPending;

  return (
    <button
      onClick={() => recrawl.mutate({ bookmarkId })}
      disabled={disabled || isLoading}
      title={isLoading ? "Re-fetching…" : "Re-fetch"}
      className={cn(
        "rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground",
        (disabled || isLoading) && "opacity-60 cursor-not-allowed",
      )}
    >
      {isLoading ? (
        <Loader2 size={16} className="animate-spin" />
      ) : (
        <RotateCw size={16} />
      )}
    </button>
  );
}


/* ---------------------------------- */
/* Main Component */
/* ---------------------------------- */
export default function LinkCard({
  bookmark,
  className,
  lists = [],
}: {
  bookmark: ZBookmarkTypeLink;
  className?: string;
  lists?: { id: string; name: string }[];
}) {
  const shareUrl = bookmark.content.url;
  const title = getBookmarkTitle(bookmark) ?? shareUrl;
  const isVideo = isVideoLink(shareUrl);
  const recrawlBookmark = useRecrawlBookmark({
    onSuccess: () => {
      // optional: toast if you want (not required)
    },
  });

  const [showTranscript, setShowTranscript] = useState(false);
  

  // const [open, setOpen] = useState(false);
  // const [transcript, setTranscript] = useState<TranscriptState>(null);

  return (
    <>
      <BookmarkLayoutAdaptingCard
        bookmark={bookmark}
        wrapTags={false}
        className={className}
        title={
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <LinkTitleAndDescription bookmark={bookmark} />
            </div>
            <div className="flex items-center gap-2">
              <ShareButton title={title} url={shareUrl} />

              {/* Re-fetch button */}
              {bookmark.content.type === BookmarkTypes.LINK && (
                <RefetchButton bookmarkId={bookmark.id} />
              )}
            {/* Transcribe Button  */}
              {isVideo && (
                <button
                  onClick={() => setShowTranscript(true)}
                  className="flex items-center gap-1 text-xs font-medium text-primary bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded transition"
                >
                  <FileText size={14} />
                  Transcribe
                </button>
              )}
            </div>
          </div>
        }
        image={(_layout, className) => (
          <LinkImage className={className} bookmark={bookmark} />
        )}
        footer={
          <div className="space-y-2">
            {lists.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                {lists.map((list) => (
                  <Link
                    key={list.id}
                    href={`/dashboard/lists/${list.id}`}
                    className="hover:underline"
                  >
                    📁 {list.name}
                  </Link>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between">
              <FooterLinkURL url={getSourceUrl(bookmark)} />
            </div>
          </div>
        }
      />

      {/* Transcript modal */}
      <VideoTranscriptModal
        open={showTranscript}
        onClose={() => setShowTranscript(false)}
        bookmarkId={bookmark.id}
      />
    </>
  );
}