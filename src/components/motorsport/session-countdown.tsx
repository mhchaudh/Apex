"use client";

import { useEffect, useState } from "react";
import type { Race } from "@/data/seasons";

const names: Record<string, string> = {
  weekend: "Race weekend begins", practice1: "Practice 1", practice2: "Practice 2", practice3: "Practice 3",
  qualifying: "Qualifying", sprint: "Sprint", sprintQualifying: "Sprint qualifying",
  sprintShootout: "Sprint shootout", race: "Grand Prix",
};

export function SessionCountdown({ races, initialNow }: { races: Race[]; initialNow: number }) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const next = races.flatMap(race => (race.sessions ?? []).flatMap(session => {
    const start = Date.parse(session.startsAt);
    return names[session.kind] && start > now ? [{ start, race, name: names[session.kind], date: session.startsAt }] : [];
  })).sort((a, b) => a.start - b.start)[0];

  if (!next) return <p className="border-t pt-3 text-sm text-muted-foreground">No upcoming session time available.</p>;

  const seconds = Math.ceil((next.start - now) / 1000);
  const units = [Math.floor(seconds / 86400), Math.floor(seconds % 86400 / 3600),
    Math.floor(seconds % 3600 / 60), seconds % 60];

  return (
    <section aria-label="Next scheduled start" className="border-t pt-3">
      <p className="text-xs text-muted-foreground">{next.race.name}</p>
      <p className="mt-1 text-sm font-semibold">{next.name}</p>
      <time dateTime={next.date} className="mt-1 block font-mono text-lg font-medium text-primary">
        {units.map((value, index) => `${String(value).padStart(2, "0")}${["d", "h", "m", "s"][index]}`).join(" ")}
      </time>
    </section>
  );
}
