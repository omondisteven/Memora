// apps/web/components/videos/VideoTranscriptDialog.tsx
"use client";

import { useCallback } from "react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Spinner from "@/components/ui/spinner";
import { api } from "@/lib/trpc";

interface VideoTranscriptDialogProps {
  bookmarkId: string;
  open: boolean;
  onClose: (open: boolean) => void;
}

export default function VideoTranscriptDialog({
  bookmarkId,
  open,
  onClose,
}: VideoTranscriptDialogProps) {
  /**
   * Poll transcript while dialog is open AND job is active
   */
  const transcriptQuery = api.videos.getTranscript.useQuery(
    { bookmarkId },
    {
      enabled: open,
      refetchInterval: (data) => {
        if (!data) return false;
        return data.status === "pending" || data.status === "processing"
          ? 2000
          : false;
      },
    },
  );

  /**
   * Enqueue transcription job
   * (React Query v5 uses isPending, not isLoading)
   */
  const transcribeMutation = api.videos.transcribe.useMutation();

  const startTranscription = useCallback(() => {
    if (transcribeMutation.isPending) return;
    transcribeMutation.mutate({ bookmarkId });
  }, [bookmarkId, transcribeMutation]);

  const transcript = transcriptQuery.data;
  const status = transcript?.status;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Video Transcript</DialogTitle>
        </DialogHeader>

        {/* No transcript yet */}
        {transcript === null && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Generate an AI transcript from the original video source.
            </p>

            <button
              onClick={startTranscription}
              disabled={transcribeMutation.isPending}
              className="btn-primary self-start"
            >
              {transcribeMutation.isPending
                ? "Starting…"
                : "Generate transcript"}
            </button>
          </div>
        )}

        {/* Queued */}
        {status === "pending" && (
          <div className="flex items-center gap-2 text-sm">
            <Spinner />
            <span>Queued for transcription…</span>
          </div>
        )}

        {/* Processing */}
        {status === "processing" && (
          <div className="flex items-center gap-2 text-sm">
            <Spinner />
            <span>Transcribing video…</span>
          </div>
        )}

        {/* Completed */}
        {status === "completed" && transcript?.text && (
          <div className="max-h-[60vh] overflow-y-auto rounded-md border p-3">
            <pre className="whitespace-pre-wrap text-sm">
              {transcript.text}
            </pre>
          </div>
        )}

        {/* Failed */}
        {status === "failed" && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-destructive">
              Transcription failed.
            </p>

            <button
              onClick={startTranscription}
              disabled={transcribeMutation.isPending}
              className="btn-secondary self-start"
            >
              Retry
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
