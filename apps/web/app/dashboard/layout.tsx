// apps/web/app/dashboard/layout.tsx
import { redirect } from "next/navigation";
import AllLists from "@/components/dashboard/sidebar/AllLists";
import AllFeeds from "@/components/dashboard/sidebar/AllFeeds";
import MobileSidebar from "@/components/shared/sidebar/MobileSidebar";
import Sidebar from "@/components/shared/sidebar/Sidebar";
import SidebarLayout from "@/components/shared/sidebar/SidebarLayout";
import { Separator } from "@/components/ui/separator";
import { UserSettingsContextProvider } from "@/lib/userSettings";
import { api } from "@/server/api/client";
import { getServerAuthSession } from "@/server/auth";
import { TRPCError } from "@trpc/server";
import { TFunction } from "i18next";
import {
  Archive,
  ClipboardList,
  Highlighter,
  Home,
  Search,
  Tag,
  Rss, 
} from "lucide-react";

import { PluginManager, PluginType } from "@karakeep/shared/plugins";
import { tryCatch } from "@karakeep/shared/tryCatch";

export default async function Dashboard({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  const session = await getServerAuthSession();
  if (!session) {
    redirect("/");
  }

  const [lists, userSettings, feeds] = await Promise.all([
    tryCatch(api.lists.list()),
    tryCatch(api.users.settings()),
    tryCatch(api.feeds.list()),
  ]);

  if (userSettings.error) {
    if (userSettings.error instanceof TRPCError) {
      if (
        userSettings.error.code === "NOT_FOUND" ||
        userSettings.error.code === "UNAUTHORIZED"
      ) {
        redirect("/logout");
      }
    }
    throw userSettings.error;
  }

  if (lists.error) {
    throw lists.error;
  }

  // Add error handling for feeds
  if (feeds.error) {
    // Handle feed error - you might want to log it but not throw
    // since feeds might not be critical for the layout to function
    console.error("Error fetching feeds:", feeds.error);
    // Continue without feeds, they'll be handled as empty
  }

  const items = (t: TFunction) =>
    [
      {
        name: t("common.home"),
        icon: <Home size={18} />,
        path: "/dashboard/bookmarks",
      },
      PluginManager.isRegistered(PluginType.Search)
        ? [
            {
              name: t("common.search"),
              icon: <Search size={18} />,
              path: "/dashboard/search",
            },
          ]
        : [],
      {
        name: t("common.tags"),
        icon: <Tag size={18} />,
        path: "/dashboard/tags",
      },
      {
        name: t("common.highlights"),
        icon: <Highlighter size={18} />,
        path: "/dashboard/highlights",
      },
      {
        name: t("common.archive"),
        icon: <Archive size={18} />,
        path: "/dashboard/archive",
      },

    //   {
    //   name: "RSS Feeds",
    //   icon: <Rss size={18} />,
    //   path: "/dashboard/feeds",
    // },
    ].flat();

  const mobileSidebar = (t: TFunction) => [
    ...items(t),
    {
      name: t("lists.all_lists"),
      icon: <ClipboardList size={18} />,
      path: "/dashboard/lists",
    },
  ];

  return (
    <UserSettingsContextProvider userSettings={userSettings.data}>
      <SidebarLayout
        sidebar={
          <Sidebar
            items={items}
            extraSections={
              <>
                <Separator />
                <AllFeeds initialData={feeds.data || { feeds: [] }} />
                <Separator />
                <AllLists initialData={lists.data} />
              </>
            }
          />
        }
        mobileSidebar={<MobileSidebar items={mobileSidebar} />}
        modal={modal}
      >
        {children}
      </SidebarLayout>
    </UserSettingsContextProvider>
  );
}
