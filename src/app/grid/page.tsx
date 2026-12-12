import type { Metadata } from "next";
import { PageHeading } from "@/components/preview/page-heading";
import { GridOverview } from "@/components/preview/season-views";

export const metadata: Metadata = { title: "Grid" };

export default function GridPage() {
  return (
    <>
      <PageHeading title="Grid" />
      <GridOverview />
    </>
  );
}
