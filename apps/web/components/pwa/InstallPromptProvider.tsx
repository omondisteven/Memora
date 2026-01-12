"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

type InstallContextType = {
  canInstall: boolean;
  promptInstall: () => Promise<void>;
};

const InstallContext = createContext<InstallContextType | null>(null);

export function InstallPromptProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [canInstall, setCanInstall] = useState(false);

  useEffect(() => {
    const isInstalled =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as any).standalone;

    if (isInstalled) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setCanInstall(true);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setCanInstall(false);
  };

  return (
    <InstallContext.Provider value={{ canInstall, promptInstall }}>
      {children}
    </InstallContext.Provider>
  );
}

export function useInstallPrompt() {
  const ctx = useContext(InstallContext);
  if (!ctx) {
    throw new Error("useInstallPrompt must be used inside InstallPromptProvider");
  }
  return ctx;
}
