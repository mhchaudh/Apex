import type { Metadata } from "next";
import { PageHeading } from "@/components/preview/page-heading";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "AI" };

export default function AiPage() {
  return (
    <>
      <PageHeading
        title="AI companion"
        description="A place to ask questions about the season."
        showSeason={false}
      />
      <EmptyState
        title="Companion in development"
        description="The companion will be available once an AI provider is connected."
      />
    </>
  );
}
