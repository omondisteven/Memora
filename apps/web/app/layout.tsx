// apps/web/app/layout.tsx
import type { Metadata, Viewport } from "next";
import React from "react";
import { Inter } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

// import "@karakeep/tailwind-config/globals.css";
import "../../../tooling/tailwind/globals.css";


import { loadAllPlugins } from "@karakeep/shared-server";
import { clientConfig } from "@karakeep/shared/config";
import { AlertProvider } from "@karakeep/shared-react/contexts";
import { AlertContainer } from "@karakeep/shared-react/components/alerts";

import Providers from "@/lib/providers";
import { Toaster } from "@/components/ui/toaster";
import { getUserLocalSettings } from "@/lib/userLocalSettings/userLocalSettings";
import { getServerAuthSession } from "@/server/auth";

// ✅ NEW: PWA install prompt
import InstallPrompt from "@/components/pwa/InstallPrompt";
import { InstallPromptProvider } from "@/components/pwa/InstallPromptProvider";
import InstallReminderToast from "@/components/pwa/InstallReminderToast";

await loadAllPlugins();

const inter = Inter({
  subsets: ["latin"],
  fallback: ["sans-serif"],
});

export const metadata: Metadata = {
  title: "Karakeep",
  applicationName: "Karakeep",
  description:
    "The Bookmark Everything app. Hoard links, notes, and images and they will get automatically tagged AI.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Karakeep",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerAuthSession();
  const userSettings = await getUserLocalSettings();
  const isRTL = userSettings.lang === "ar";

  return (
    <html
      lang={userSettings.lang}
      dir={isRTL ? "rtl" : "ltr"}
      suppressHydrationWarning
    >
      <body className={inter.className}>
        <NuqsAdapter>
          <AlertProvider>
            <Providers
              session={session}
              clientConfig={clientConfig}
              userLocalSettings={userSettings}
            >
              {/* PWA install prompt (browser-only) */}
              <InstallPrompt />

              <InstallPromptProvider>
                {children}
                <InstallReminderToast />
              </InstallPromptProvider>

              <ReactQueryDevtools initialIsOpen={false} />
            </Providers>

            <AlertContainer />
            <Toaster />
          </AlertProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}

