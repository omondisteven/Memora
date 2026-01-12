// apps/web/app/share/page.tsx
import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/server/auth";

interface SharePageProps {
  searchParams: Promise<{
    url?: string;
    title?: string;
    text?: string;
  }>;
}

export default async function SharePage({ searchParams }: SharePageProps) {
  const session = await getServerAuthSession();

  // 1️⃣ Not logged in → go to sign-in, preserve intent
  if (!session) {
    redirect("/signin");
  }

  // 2️⃣ Await searchParams (CRITICAL)
  const params = await searchParams;

  // 3️⃣ If no shared data, just go home
  if (!params.url && !params.text) {
    redirect("/dashboard/bookmarks");
  }

  // 4️⃣ Redirect into bookmarks page with prefill
  const qp = new URLSearchParams();

  if (params.url) qp.set("url", params.url);
  if (params.title) qp.set("title", params.title);
  if (params.text) qp.set("text", params.text);
  qp.set("fromShare", "1");

  redirect(`/dashboard/bookmarks?${qp.toString()}`);
}
