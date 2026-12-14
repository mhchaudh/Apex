import Link from "next/link";
import { intelligenceHref, type AiContext } from "@/lib/ai/context";

export function AskIntelligenceLink({ context }: { context: AiContext }) {
  return (
    <Link href={intelligenceHref(context)} prefetch={false}
      className="inline-flex min-h-9 items-center text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-primary">
      Ask APEX Intelligence
    </Link>
  );
}
