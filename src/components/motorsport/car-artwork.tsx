import Image from "next/image";
import type { Team } from "@/data/preview-seasons";

export function CarArtwork({ team }: { team: Team }) {
  return (
    <div className="relative aspect-[3/2] overflow-hidden rounded-xl bg-[#242426]">
      <Image
        src={team.carArtwork}
        alt={`${team.name} fictional race car`}
        fill
        unoptimized
        className="object-cover"
      />
    </div>
  );
}
