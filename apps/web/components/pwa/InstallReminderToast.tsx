"use client";

import { useEffect, useState } from "react";
import { useInstallPrompt } from "./InstallPromptProvider";

const STORAGE_KEY = "karakeep-install-dismissed";

export default function InstallReminderToast() {
  const { canInstall, promptInstall } = useInstallPrompt();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!canInstall) return;

    const dismissed = localStorage.getItem(STORAGE_KEY);
    if (dismissed) return;

    const timer = setTimeout(() => setVisible(true), 3000);
    return () => clearTimeout(timer);
  }, [canInstall]);

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 w-[320px] rounded-lg border bg-background p-4 shadow-lg">
      <p className="text-sm font-medium">
        Install Karakeep for faster saving
      </p>
      <p className="text-xs text-muted-foreground mt-1">
        Save links directly from Share without copy-paste
      </p>

      <div className="mt-3 flex justify-end gap-2">
        <button
          onClick={() => {
            localStorage.setItem(STORAGE_KEY, "1");
            setVisible(false);
          }}
          className="text-xs text-muted-foreground hover:underline"
        >
          Later
        </button>

        <button
          onClick={async () => {
            await promptInstall();
            setVisible(false);
          }}
          className="text-xs font-medium text-primary hover:underline"
        >
          Install
        </button>
      </div>
    </div>
  );
}
