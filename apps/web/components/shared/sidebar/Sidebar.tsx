// apps\web\components\shared\sidebar\Sidebar.tsx
import { useTranslation } from "@/lib/i18n/server";
import { TFunction } from "i18next";

import serverConfig from "@karakeep/shared/config";

import SidebarItem from "./SidebarItem";
import SidebarVersion from "./SidebarVersion";
import { TSidebarItem } from "./TSidebarItem";

export default async function Sidebar({
  items,
  extraSections,
}: {
  items: (t: TFunction) => TSidebarItem[];
  extraSections?: React.ReactNode;
}) {
  // oxlint-disable-next-line rules-of-hooks
  const { t } = await useTranslation();

  return (
    <aside className="flex h-[calc(100vh-64px)] w-60 flex-col overflow-hidden border-r">
      {/* Fixed main navigation section */}
      <div className="flex-shrink-0 p-4">
        <ul className="space-y-2 text-sm">
          {items(t).map((item) => (
            <SidebarItem
              key={item.name}
              logo={item.icon}
              name={item.name}
              path={item.path}
            />
          ))}
        </ul>
      </div>
      
      {/* Scrollable extra sections (Lists, RSS Feeds) */}
      <div className="flex-1 overflow-y-auto p-4 pt-0">
        {extraSections}
      </div>
      
      {/* Fixed version at bottom */}
      <div className="flex-shrink-0 p-4 pt-0">
        <SidebarVersion serverVersion={serverConfig.serverVersion} />
      </div>
    </aside>
  );
}