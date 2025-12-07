// apps/web/components/alerts/ListAdditionAlert.tsx
import React, { useEffect, useState } from 'react';
import { X, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert';
import { cn } from '@/lib/utils';

interface ListAdditionAlertProps {
  bookmarkId: string;
  bookmarkTitle: string;
  lists: Array<{ id: string; name: string }>;
  onDismiss: () => void;
  className?: string;
}

export function ListAdditionAlert({
  bookmarkId,
  bookmarkTitle,
  lists,
  onDismiss,
  className,
}: ListAdditionAlertProps) {
  const [isVisible, setIsVisible] = useState(true);

  // Auto-dismiss after 8 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onDismiss, 300); // Wait for fade-out animation
    }, 8000);

    return () => clearTimeout(timer);
  }, [onDismiss]);

  if (!isVisible) return null;

  const bookmarkTitleDisplay = bookmarkTitle.length > 50 
    ? `${bookmarkTitle.substring(0, 50)}...` 
    : bookmarkTitle;

  return (
    <Alert className={cn(
      "fixed bottom-4 right-4 w-96 max-w-[calc(100vw-2rem)] shadow-lg animate-in slide-in-from-bottom-4",
      "border-l-4 border-l-blue-500 bg-blue-50 dark:bg-blue-950",
      className
    )}>
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-blue-100 dark:bg-blue-900 p-2">
          <List className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        </div>
        
        <div className="flex-1">
          <AlertTitle className="text-blue-800 dark:text-blue-300 font-medium">
            Added to Lists Automatically
          </AlertTitle>
          <AlertDescription className="mt-1 text-blue-700 dark:text-blue-400">
            <p className="font-medium">{bookmarkTitleDisplay}</p>
            <p className="mt-1 text-sm">Based on generated tags, added to:</p>
            <ul className="mt-2 space-y-1">
              {lists.map((list) => (
                <li key={list.id} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                  <span className="text-sm">{list.name}</span>
                </li>
              ))}
            </ul>
          </AlertDescription>
        </div>
        
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setIsVisible(false);
            setTimeout(onDismiss, 300);
          }}
          className="h-6 w-6 p-0 hover:bg-blue-100 dark:hover:bg-blue-900"
        >
          <X className="h-3 w-3" />
          <span className="sr-only">Dismiss</span>
        </Button>
      </div>
    </Alert>
  );
}