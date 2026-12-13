import type { Metadata } from "next";
import { ChampionshipProgression } from "@/components/motorsport/championship-progression";
import { TelemetryInsights } from "@/components/motorsport/telemetry-comparison";
import { PageHeading } from "@/components/preview/page-heading";

export const metadata: Metadata = { title: "Insights" };

export default function InsightsPage() {
  return (
    <>
      <PageHeading title="Insights" />
      <div className="space-y-9 sm:space-y-12">
        <ChampionshipProgression />
        <TelemetryInsights />
      </div>
    </>
  );
}
