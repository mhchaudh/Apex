import Image from "next/image";
import type { CSSProperties } from "react";
import type { Team } from "@/data/preview-seasons";

export function CarArtwork({ team }: { team: Team }) {
  return (
    <div
      className="livery-art relative aspect-[2.2] overflow-hidden rounded-lg"
      style={{ "--livery-color": team.color } as CSSProperties}
    >
      <Image
        src={team.carArtwork}
        alt={`Studio illustration of the fictional ${team.name} race car`}
        fill
        unoptimized
        className="object-contain p-3 sm:p-4"
      />
    </div>
  );
}
