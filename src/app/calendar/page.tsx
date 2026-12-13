import type { Metadata } from "next";
import { PageHeading } from "@/components/preview/page-heading";
import { RaceCalendar } from "@/components/motorsport/race-calendar";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <>
      <PageHeading title="Calendar" />
      <RaceCalendar />
    </>
  );
}
