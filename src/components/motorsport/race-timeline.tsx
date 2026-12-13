"use client";

import { useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { timelineCategories, type RaceTimelineEvent, type TimelineCategory } from "@/lib/timeline/race-events";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

const filters: Array<{ value: TimelineCategory | "all"; label: string }> = [
  { value: "all", label: "All events" },
  ...(Object.keys(timelineCategories) as TimelineCategory[]).map(value => ({ value, label: timelineCategories[value] })),
];

export function RaceTimeline({ events }: { events: RaceTimelineEvent[] }) {
  const [category, setCategory] = useState<TimelineCategory | "all">("all");
  const visible = category === "all" ? events : events.filter(event => event.category === category);

  return (
    <section aria-labelledby="race-events" className="space-y-4">
      <h2 id="race-events" className="text-xl font-semibold">Race timeline</h2>
      <div role="group" aria-label="Timeline event category" className="flex flex-wrap gap-x-5 border-b">
        {filters.map(filter => (
          <button key={filter.value} type="button" aria-pressed={category === filter.value} onClick={() => setCategory(filter.value)}
            className="min-h-10 border-b-2 border-transparent text-sm text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:font-semibold aria-pressed:text-foreground">
            {filter.label}
          </button>
        ))}
      </div>
      {visible.length ? (
        <ol className="divide-y border-b">
          {visible.map(event => (
            <li key={event.id} data-event={event.kind} className="grid gap-x-5 gap-y-1 py-3 sm:grid-cols-[6rem_minmax(0,1fr)]">
              <div className="flex flex-wrap items-baseline gap-x-2 text-xs sm:flex-col sm:gap-y-0.5">
                {event.lap !== null && <span className="font-mono font-medium text-foreground">Lap {event.lap}</span>}
                <time dateTime={event.timestamp} className="font-mono text-muted-foreground">{clock.format(new Date(event.timestamp))} UTC</time>
              </div>
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${event.kind === "red-flag" ? "text-primary" : ""}`}>{event.title}</p>
                {event.messages?.length === 1 && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{event.messages[0]}</p>}
                {event.messages && event.messages.length > 1 && (
                  <ul className="mt-1 space-y-0.5 text-xs leading-relaxed text-muted-foreground">
                    {event.messages.map((message, index) => <li key={`${index}:${message}`}>{message}</li>)}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : <EmptyState title="No events in this category" description="Choose another category to see recorded race events." />}
      <p className="text-xs text-muted-foreground">
        Lead changes reflect recorded positions. Selected pit stops include the leader, podium finishers, stops under race neutralisation, and the fastest timed stops.
      </p>
    </section>
  );
}
