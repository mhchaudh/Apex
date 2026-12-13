"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useSeason } from "@/components/preview/season-provider";

export function ProfilePortrait({ sources, name }: { sources: string[]; name: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = sources.find(source => !failed.includes(source));
  if (!src) return null;
  const advancePortrait = () => setFailed(previous => [...previous, src]);
  return (
    <div className="relative h-28 w-24 shrink-0 self-end sm:h-48 sm:w-44">
      <Image src={src} alt={name} fill sizes="(min-width: 640px) 176px, 96px" unoptimized
        onError={advancePortrait}
        onLoad={event => {
          if (Math.min(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight) < 240) advancePortrait();
        }}
        className="object-contain object-bottom" />
    </div>
  );
}

export function SeasonProfileBack({ season, href, label }: { season: string; href: string; label: string }) {
  const { selectSeason } = useSeason();
  return (
    <Link href={href} onClick={() => selectSeason(season)}
      className="inline-flex min-h-9 items-center gap-2 text-sm text-muted-foreground hover:text-primary">
      <ArrowLeft className="size-4" aria-hidden="true" /> {label}
    </Link>
  );
}
