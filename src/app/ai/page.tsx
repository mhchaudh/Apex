import type { Metadata } from "next";
import { IntelligenceChat } from "@/components/motorsport/intelligence-chat";
import { PageHeading } from "@/components/preview/page-heading";

export const metadata: Metadata = { title: "APEX Intelligence" };

export default function AiPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeading title="APEX Intelligence" showSeason={false} />
      <IntelligenceChat />
    </div>
  );
}
