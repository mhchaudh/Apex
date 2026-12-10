import type { Metadata } from "next";
import { PageHeading } from "@/components/preview/page-heading";
import { StandingsOverview } from "@/components/preview/season-views";

export const metadata: Metadata = { title: "Standings" };

export default function StandingsPage() {
  return (
    <>
      <PageHeading title="Standings" description="Sample championship points for drivers and teams." />
      <StandingsOverview />
    </>
  );
}
