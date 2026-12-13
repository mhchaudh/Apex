"use client";

import { useState } from "react";
import Image from "next/image";

export function DriverNumber({ number, artwork, colour }: { number: number | null; artwork?: string; colour?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  if (number === null) return null;

  return (
    <span
      role="img"
      aria-label={`Car number ${number}`}
      className="relative inline-grid h-5 w-7 shrink-0 place-items-center"
      style={{ color: colour }}
    >
      {artwork && failedSrc !== artwork ? (
        <Image src={artwork} alt="" fill unoptimized onError={() => setFailedSrc(artwork)} className="object-contain" />
      ) : (
        <span aria-hidden="true" className="font-display text-xl leading-none font-bold italic tabular-nums">
          {number}
        </span>
      )}
    </span>
  );
}
