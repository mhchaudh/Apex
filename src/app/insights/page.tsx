import type { Metadata } from "next";
import { PageHeading } from "@/components/preview/page-heading";
import { SeasonStats } from "@/components/preview/season-stats";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Insights" };

export default function InsightsPage() {
  return (
    <>
      <PageHeading title="Insights" description="A summary of the selected demo season." />
      <div className="space-y-5">
        <SeasonStats />
        <EmptyState
          title="No race analysis yet"
          description="Race analysis will appear here once race data is available."
        />
      </div>
    </>
  );
}
