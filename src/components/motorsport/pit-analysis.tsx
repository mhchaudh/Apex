"use client";

import { useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { compounds, paceLabel, type PaceSample, type PitStop } from "@/lib/strategy/stints";

const views = [
  { id: "stops", label: "Stops" },
  { id: "drivers", label: "Drivers" },
  { id: "constructors", label: "Constructors" },
] as const;

type Metric = "stationary" | "lane";
const metrics = { stationary: "Stationary", lane: "Pit lane" };
const duration = (seconds: number | null) => seconds === null ? "Unavailable" : `${seconds.toFixed(3)} s`;

function Pace({ pace }: { pace: PaceSample }) {
  return pace.seconds === null ? "–" : (
    <>
      {paceLabel(pace.seconds)}
      <span className="block font-sans text-muted-foreground">{pace.laps} laps</span>
    </>
  );
}

function TyreChange({ stop }: { stop: PitStop }) {
  if (stop.previous === null || stop.next === null) return "–";
  const previous = compounds[stop.previous];
  const next = compounds[stop.next];
  const label = `${previous.label} to ${next.label}`;
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden="true" style={{ color: previous.colour }}>{previous.short}</span>
      <span aria-hidden="true" className="text-muted-foreground">→</span>
      <span aria-hidden="true" style={{ color: next.colour }}>{next.short}</span>
    </span>
  );
}

function StopTable({ stops }: { stops: PitStop[] }) {
  const timing = [
    { label: "Tyres", value: (stop: PitStop) => <TyreChange stop={stop} /> },
    { label: "Stationary", value: (stop: PitStop) => duration(stop.stationary) },
    { label: "Pit lane", value: (stop: PitStop) => duration(stop.lane) },
    { label: "Pre-stop pace", value: (stop: PitStop) => <Pace pace={stop.before} /> },
    { label: "Post-stop pace", value: (stop: PitStop) => <Pace pace={stop.after} /> },
  ];
  return (
    <table className="w-full border-y text-left text-sm">
      <caption className="sr-only">Recorded pit stops</caption>
      <thead className="border-b text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="py-2 pr-3 font-medium">Lap</th>
          <th scope="col" className="py-2 font-medium">Driver</th>
          {timing.map(column => <th key={column.label} scope="col" className="hidden py-2 pl-2 text-right font-medium lg:table-cell">{column.label}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y">
        {stops.map(stop => (
          <tr key={stop.id}>
            <td className="py-3 pr-3 align-top font-mono">{stop.lap}</td>
            <th scope="row" className="py-3 font-semibold">
              <span>{stop.driver}</span>
              {stop.team && <span className="block text-xs font-normal text-muted-foreground">{stop.team}</span>}
              <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-normal lg:hidden">
                {timing.map(column => (
                  <div key={column.label}>
                    <dt className="text-muted-foreground">{column.label}</dt>
                    <dd className="font-mono">{column.value(stop)}</dd>
                  </div>
                ))}
              </dl>
            </th>
            {timing.map(column => <td key={column.label} className="hidden py-3 pl-2 text-right align-top font-mono text-xs lg:table-cell">{column.value(stop)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function compare(stops: PitStop[], view: "drivers" | "constructors") {
  const groups = new Map<string, { label: string; stops: PitStop[] }>();
  for (const stop of stops) {
    const key = view === "drivers" ? String(stop.driverNumber) : stop.team;
    if (!key) continue;
    const group = groups.get(key) ?? { label: view === "drivers" ? stop.driver : key, stops: [] };
    group.stops.push(stop);
    groups.set(key, group);
  }
  const stats = (rows: PitStop[], metric: Metric) => {
    const values = rows.flatMap(stop => stop[metric] === null ? [] : [stop[metric]]);
    return {
      best: values.length ? Math.min(...values) : null,
      average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
      timed: values.length,
    };
  };
  return Array.from(groups, ([id, group]) => ({
    id, label: group.label, total: group.stops.length,
    stationary: stats(group.stops, "stationary"), lane: stats(group.stops, "lane"),
  })).sort((a, b) => (a.stationary.average ?? Infinity) - (b.stationary.average ?? Infinity) ||
    (a.lane.average ?? Infinity) - (b.lane.average ?? Infinity) || a.label.localeCompare(b.label));
}

function ComparisonTable({ stops, view }: { stops: PitStop[]; view: "drivers" | "constructors" }) {
  const rows = compare(stops, view);
  if (!rows.length) return <EmptyState title="Constructor comparison unavailable" description="The stops shown have no confirmed team." />;
  return (
    <table className="w-full border-y text-left text-sm">
      <caption className="sr-only">Pit stop comparison by {view}</caption>
      <thead className="border-b text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="py-2 pr-2 font-medium">{view === "drivers" ? "Driver" : "Constructor"}</th>
          <th scope="col" className="py-2 pr-2 text-right font-medium">Stops</th>
          <th scope="col" className="py-2 pr-2 text-right font-medium">Stationary</th>
          <th scope="col" className="py-2 text-right font-medium">Pit lane</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map(row => (
          <tr key={row.id}>
            <th scope="row" className="py-3 pr-2 text-sm font-semibold">{row.label}</th>
            <td className="py-3 pr-2 text-right font-mono text-xs">{row.total}</td>
            {(["stationary", "lane"] as const).map(metric => (
              <td key={metric} className="py-3 text-right font-mono text-xs sm:pl-3">
                {row[metric].average === null ? "Unavailable" : (
                  <>
                    <span className="block">{duration(row[metric].average)} avg</span>
                    <span className="block text-muted-foreground">{duration(row[metric].best)} best · {row[metric].timed} timed</span>
                  </>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PitAnalysis({ stops }: { stops: PitStop[] | null }) {
  const [view, setView] = useState<typeof views[number]["id"]>("stops");
  const [metric, setMetric] = useState<Metric>(() => stops?.some(stop => stop.stationary !== null) ? "stationary" : "lane");
  if (!stops?.length) return (
    <EmptyState title="No pit stops to show" description={stops === null
      ? "OpenF1 pit stop data is unavailable for this race." : "No recorded pit stops match this view."} />
  );
  const fastest = stops.filter(stop => stop[metric] !== null)
    .sort((a, b) => (a[metric] ?? Infinity) - (b[metric] ?? Infinity)).slice(0, 3);
  return (
    <section aria-labelledby="pit-stops" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id="pit-stops" className="text-lg font-semibold">Fastest recorded stops</h3>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Rank by
          <select value={metric} onChange={event => setMetric(event.target.value === "lane" ? "lane" : "stationary")}
            className="h-8 rounded-sm border bg-background px-2 text-sm text-foreground">
            <option value="stationary">Stationary time</option>
            <option value="lane">Pit lane time</option>
          </select>
        </label>
      </div>
      {fastest.length ? (
        <ol className="divide-y border-y text-sm">
          {fastest.map(stop => (
            <li key={stop.id} className="flex items-baseline justify-between gap-3 py-2">
              <span><span className="font-semibold">{stop.driver}</span>{stop.team && <span className="ml-2 text-xs text-muted-foreground">{stop.team}</span>}</span>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">L{stop.lap} · <span className="text-foreground">{duration(stop[metric])}</span></span>
            </li>
          ))}
        </ol>
      ) : <p className="border-t py-3 text-sm text-muted-foreground">{metrics[metric]} timing is unavailable for these stops.</p>}
      <div role="group" aria-label="Pit stop comparison" className="flex flex-wrap gap-x-4 border-b">
        {views.map(option => (
          <button type="button" key={option.id} aria-pressed={view === option.id} onClick={() => setView(option.id)}
            className="min-h-9 border-b-2 border-transparent text-sm font-semibold text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-foreground">
            {option.label}
          </button>
        ))}
      </div>
      {view === "stops" ? <StopTable stops={stops} /> : <ComparisonTable stops={stops} view={view} />}
      <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
        Stationary time measures the stopped car. Pit lane time covers the full visit.
        Pre- and post-stop pace each use at least three clean timed laps within five laps of the stop.
        OpenF1 can record a pit visit without publishing both timings. A dash indicates insufficient clean laps
        or an unconfirmed tyre change.
      </p>
    </section>
  );
}
