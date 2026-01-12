// apps/web/components/dashboard/lists/ListLink.tsx
"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export function ListLink({
  listId,
  children,
  className,
}: {
  listId: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={`/dashboard/lists/${listId}`}
      className={className}
    >
      {children}
    </Link>
  );
}
