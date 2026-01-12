// apps/web/app/lists/[id]/page.tsx
import { notFound } from "next/navigation";
import ListView from "@/components/dashboard/lists/ListView";

interface PageProps {
  params: {
    id: string;
  };
}

export default function ListPage({ params }: PageProps) {
  if (!params.id) {
    notFound();
  }

  return <ListView listId={params.id} />;
}
