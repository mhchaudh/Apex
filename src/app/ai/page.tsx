import type { Metadata } from "next";
import { IntelligenceChat } from "@/components/motorsport/intelligence-chat";
import { PageHeading } from "@/components/preview/page-heading";

import { parseAiContext } from "@/lib/ai/context";

export const metadata: Metadata = { title: "APEX Intelligence" };

export default async function AiPage({ searchParams }: {
  searchParams: Promise<{ season?: string; race?: string; driver?: string; constructorId?: string }>;
}) {
  const query = await searchParams;
  const parsed = parseAiContext({ season: query.season, race: query.race, driver: query.driver, constructorId: query.constructorId });
  const pageContext = parsed?.season && (parsed.race || parsed.driver || parsed.constructorId) ? parsed : undefined;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeading title="APEX Intelligence" showSeason={false} />
      <IntelligenceChat pageContext={pageContext} />
    </div>
  );
}
