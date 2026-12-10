import type { Metadata } from "next";
import { PageHeading } from "@/components/preview/page-heading";
import { CalendarOverview } from "@/components/preview/season-views";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <>
      <PageHeading title="Calendar" description="Race weekends in the selected demo season." />
      <CalendarOverview />
    </>
  );
}
