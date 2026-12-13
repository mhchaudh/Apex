"use client";

import { useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PitAnalysis } from "./pit-analysis";
import { compounds, paceLabel, type Compound, type RaceStrategyData } from "@/lib/strategy/stints";

type DriverStrategy = RaceStrategyData["drivers"][number];

function CompoundMark({ compound }: { compound: Compound }) {
  const tyre = compounds[compound];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: tyre.colour }} />
      {tyre.label}
    </span>
  );
}

function StintDetails({ driver }: { driver: DriverStrategy }) {
  return (
    <table className="mt-3 w-full table-fixed border-t text-left text-xs">
      <caption className="sr-only">Stints for {driver.name}</caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="w-[22%] py-2 pr-1 font-medium">Compound</th>
          <th scope="col" className="w-[24%] py-2 pr-1 font-medium">Laps</th>
          <th scope="col" className="w-[23%] py-2 pr-1 font-medium">Age at start</th>
          <th scope="col" className="py-2 text-right font-medium">Clean pace</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {driver.stints.map(stint => (
          <tr key={stint.number}>
            <th scope="row" className="py-2 pr-1 font-medium"><CompoundMark compound={stint.compound} /></th>
            <td className="py-2 pr-1 font-mono">
              {stint.length === null ? "–" : (
                <>
                  {stint.firstLap}–{stint.lastLap}
                  <span className="block font-sans text-muted-foreground">{stint.length} laps</span>
                </>
              )}
            </td>
            <td className="py-2 pr-1 font-mono">{stint.tyreAge === null ? "–" : `${stint.tyreAge} laps`}</td>
            <td className="py-2 text-right font-mono">
              {stint.pace === null ? "–" : (
                <>
                  {paceLabel(stint.pace)}
                  <span className="block font-sans text-muted-foreground">{stint.samples} laps</span>
                </>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function RaceStrategy({ data }: { data: RaceStrategyData }) {
  const [view, setView] = useState<"stints" | "pit">(data.drivers.some(driver => driver.stints.length) ? "stints" : "pit");
  const [search, setSearch] = useState("");
  const [compound, setCompound] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const available = new Set(data.drivers.flatMap(driver => driver.stints.map(stint => stint.compound)));
  const legend = (Object.keys(compounds) as Compound[]).filter(key => available.has(key));
  const query = search.trim().toLowerCase();
  const visible = data.drivers.filter(driver =>
    (!selectedOnly || selected.includes(driver.number)) &&
    (view === "pit" || !compound || driver.stints.some(stint => stint.compound === compound)) &&
    `${driver.name} ${driver.team ?? ""} ${driver.number}`.toLowerCase().includes(query));
  const stintDrivers = visible.filter(driver => driver.stints.length);
  const visibleNumbers = new Set(visible.map(driver => driver.number));
  const visibleStops = data.pitStops?.filter(stop => visibleNumbers.has(stop.driverNumber)) ?? null;
  const scale = Math.max(1, data.raceLaps);

  return (
    <section aria-labelledby="tyre-strategy" className="space-y-4">
      <h2 id="tyre-strategy" className="text-xl font-semibold">Tyre strategy</h2>
      <div role="group" aria-label="Strategy view" className="flex flex-wrap gap-x-5 border-b">
        <button type="button" aria-pressed={view === "stints"} onClick={() => setView("stints")}
          className="min-h-9 border-b-2 border-transparent text-sm font-semibold text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-foreground">
          Tyre stints
        </button>
        <button type="button" aria-pressed={view === "pit"} onClick={() => setView("pit")}
          className="min-h-9 border-b-2 border-transparent text-sm font-semibold text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-foreground">
          Pit stops
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          Find a driver
          <input type="search" value={search} onChange={event => setSearch(event.target.value)}
            className="h-9 w-44 max-w-full rounded-sm border bg-background px-2 text-sm text-foreground" />
        </label>
        {view === "stints" && (
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Compound used
            <select value={compound} onChange={event => setCompound(event.target.value)}
              className="h-9 rounded-sm border bg-background px-2 text-sm text-foreground">
              <option value="">All compounds</option>
              {legend.map(key => <option key={key} value={key}>{compounds[key].label}</option>)}
            </select>
          </label>
        )}
        <label className="inline-flex min-h-9 items-center gap-2 text-muted-foreground">
          <input type="checkbox" checked={selectedOnly} onChange={event => setSelectedOnly(event.target.checked)} />
          Selected drivers only
        </label>
      </div>
      {view === "pit" ? <PitAnalysis stops={visibleStops} /> : (
        <>
          <ul aria-label="Tyre compound colours" className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {legend.map(key => <li key={key}><CompoundMark compound={key} /></li>)}
          </ul>
          {stintDrivers.length ? (
            <div className="border-y">
              <div className="grid gap-x-5 border-b py-2 md:grid-cols-[14rem_minmax(0,1fr)]">
                <p className="text-xs text-muted-foreground">Select drivers to expand stints</p>
                {data.raceLaps > 0 && (
                  <div aria-hidden="true" className="mt-1 flex justify-between font-mono text-xs text-muted-foreground md:mt-0">
                    <span>Lap 1</span><span>Lap {scale}</span>
                  </div>
                )}
              </div>
              <ul className="divide-y">
                {stintDrivers.map(driver => (
                  <li key={driver.number} className="grid min-w-0 gap-x-5 gap-y-2 py-3 md:grid-cols-[14rem_minmax(0,1fr)] md:items-center">
                    <div className="min-w-0">
                      <label className="flex min-h-7 items-center gap-2 text-sm font-semibold">
                        <input type="checkbox" checked={selected.includes(driver.number)} onChange={event => {
                          const checked = event.target.checked;
                          setSelected(previous => checked ? [...previous, driver.number] : previous.filter(number => number !== driver.number));
                        }} />
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{driver.number}</span>
                        {driver.name}
                      </label>
                      <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                        <span>Start {driver.starting ? compounds[driver.starting].label : "–"}</span>
                        <span>{driver.stops ?? "–"} stops</span>
                        <span>{driver.changes ?? "–"} changes</span>
                      </p>
                    </div>
                    <div role="group" aria-label={`${driver.name} tyre timeline`}
                      className="relative h-5 overflow-hidden rounded-sm bg-muted/65">
                      {driver.stints.map(stint => {
                        if (stint.length === null || stint.firstLap === null) return null;
                        const tyre = compounds[stint.compound];
                        const info = `${tyre.label}, laps ${stint.firstLap} to ${stint.lastLap}, ${stint.length} laps`;
                        return (
                          <span key={stint.number} role="img" aria-label={info} title={info} data-compound={stint.compound}
                            className="absolute inset-y-0 grid place-items-center overflow-hidden border-r border-background font-mono text-[0.625rem] font-bold text-[#111113]"
                            style={{ left: `${(stint.firstLap - 1) / scale * 100}%`, width: `${stint.length / scale * 100}%`, backgroundColor: tyre.colour }}>
                            {stint.length / scale >= 0.055 && <span aria-hidden="true">{tyre.short}</span>}
                          </span>
                        );
                      })}
                    </div>
                    {selected.includes(driver.number) && <div className="min-w-0 md:col-start-2"><StintDetails driver={driver} /></div>}
                  </li>
                ))}
              </ul>
            </div>
          ) : <EmptyState title="No matching drivers" description="Change the filters or select drivers in the full list." />}
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Changes count transitions between recorded stints, including same-compound sets.
            Age is prior laps on the tyres. Clean pace averages at least three timed laps outside lap one,
            pit laps, and recorded caution periods. Age and pace do not measure tyre wear.
          </p>
        </>
      )}
    </section>
  );
}
