// apps/web/components/pwa/InstallPrompt.tsx
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

let deferredPrompt: any = null;

export default function InstallPrompt() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const alreadyShown = localStorage.getItem("pwa-install-shown");
    if (alreadyShown) return;

    const handler = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e;
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handler);

    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 rounded-lg border bg-background p-4 shadow-lg md:left-auto md:right-4 md:w-96">
      <p className="text-sm font-medium">
        Install Karakeep for faster saving & sharing
      </p>

      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          onClick={async () => {
            deferredPrompt?.prompt();
            await deferredPrompt?.userChoice;
            localStorage.setItem("pwa-install-shown", "true");
            setVisible(false);
            deferredPrompt = null;
          }}
        >
          Install
        </Button>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            localStorage.setItem("pwa-install-shown", "true");
            setVisible(false);
          }}
        >
          Not now
        </Button>
      </div>
    </div>
  );
}
