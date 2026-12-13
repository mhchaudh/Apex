"use client";

import { useEffect, useId, useState } from "react";
import { useSeason } from "@/components/preview/season-provider";
import { EmptyState } from "@/components/ui/empty-state";
import type { ChampionshipProgression as Progression } from "@/data/championship-progression";
import { teamMedia } from "@/data/motorsport-media";
import { completedRounds, type Championship } from "@/data/standings";

const metrics = [
  { id: "points", label: "Cumulative points" },
  { id: "position", label: "Championship position" },
  { id: "gained", label: "Points gained" },
] as const;

const linePatterns = [undefined, "7 3", "2 3", "9 3 2 3"] as const;
const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 8 });
const signed = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 8, signDisplay: "exceptZero" });
type Metric = typeof metrics[number]["id"];
type ChartEntry = Progression["series"][number] & { color: string; dash: string | undefined };

export function ChampionshipProgression() {
  const { season, evaluatedAt } = useSeason();
  const [kind, setKind] = useState<Championship>("drivers");
  const hasRounds = season.source === "f1" && completedRounds(season.races).length > 0;

  return (
    <section aria-label="Championship progression">
      <h2 className="font-display text-3xl leading-none font-semibold sm:text-4xl">
        Championship progression
      </h2>
      <div className="mt-5 space-y-5">
        <div role="group" aria-label="Progression championship" className="inline-flex rounded-md border p-0.5">
          {(["drivers", "constructors"] as const).map(option => (
            <button key={option} type="button" aria-pressed={kind === option} onClick={() => setKind(option)}
              className="min-h-9 rounded-sm px-3 text-sm font-semibold capitalize text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground">
              {option}
            </button>
          ))}
        </div>
        {hasRounds
          ? <ProgressionData key={`${season.id}-${kind}`} season={season.id} kind={kind} evaluatedAt={evaluatedAt} />
          : <EmptyState title="Championship progression pending" description="Progression requires stored standings from completed rounds." />}
      </div>
    </section>
  );
}

function ProgressionData({ season, kind, evaluatedAt }: {
  season: string;
  kind: Championship;
  evaluatedAt: number;
}) {
  const [data, setData] = useState<Progression | null>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/standings/progression?season=${season}&kind=${kind}`, { signal: controller.signal });
        const result: Progression | null = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setData(result);
      } catch {
        if (!controller.signal.aborted) setData(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [season, kind, evaluatedAt]);

  if (data === undefined) return <p role="status" className="text-sm text-muted-foreground">Loading progression…</p>;
  if (!data) return <EmptyState title="Progression unavailable" description="Championship snapshots could not be loaded." />;
  if (!data.series.length) return <EmptyState title="No stored standings yet" description="Progression will appear when standings snapshots are imported." />;
  return <ProgressionView data={data} kind={kind} />;
}

function ProgressionView({ data, kind }: { data: Progression; kind: Championship }) {
  const { season } = useSeason();
  const { rounds, series } = data;
  const roundId = useId();
  const [selection, setSelection] = useState<string[]>();
  const [metric, setMetric] = useState<Metric>("points");
  const [round, setRound] = useState<number>();
  const selected = selection ?? series.slice(0, 3).map(entry => entry.id);
  const visible: ChartEntry[] = selected.flatMap((id, index) => {
    const entry = series.find(entry => entry.id === id);
    if (!entry) return [];
    const color = kind === "constructors" ? teamMedia(season.id, id).color
      : season.drivers.find(driver => driver.id === id)?.team?.color;
    return { ...entry, color: color ?? "var(--muted-foreground)", dash: linePatterns[index] };
  });
  const latest = rounds.findLastIndex((_, index) => series.some(entry => entry.samples[index] !== null));
  const selectedIndex = rounds.findIndex(item => item.round === round);
  const roundIndex = selectedIndex === -1 ? latest : selectedIndex;
  const activeRound = rounds[roundIndex];
  const coverage = rounds.filter((_, index) => series.some(entry => entry.samples[index] !== null)).length;

  return (
    <div className="space-y-4">
      <details className="border-y">
        <summary className="cursor-pointer py-2 text-sm font-medium">
          Select {kind} · {visible.length} of {linePatterns.length}
        </summary>
        <div className="grid gap-x-5 gap-y-2 pb-3 sm:grid-cols-2 lg:grid-cols-3">
          {series.map(({ id, name }) => (
            <label key={id} className="flex items-center gap-2 text-sm has-disabled:text-muted-foreground">
              <input type="checkbox" checked={selected.includes(id)}
                disabled={selected.length >= linePatterns.length && !selected.includes(id)}
                onChange={event => setSelection(event.target.checked ? [...selected, id] : selected.filter(entry => entry !== id))} />
              {name}
            </label>
          ))}
        </div>
      </details>
      <div role="group" aria-label="Progression metric" className="flex flex-wrap gap-1 border-b">
        {metrics.map(option => (
          <button type="button" key={option.id} aria-pressed={metric === option.id} onClick={() => setMetric(option.id)}
            className="border-b-2 border-transparent px-2 py-2 text-sm text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-foreground">
            {option.label}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(22rem,2fr)] xl:gap-7">
          <div className="min-w-0 space-y-3">
            <ul aria-label="Chart legend" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {visible.map(({ id, name, color, dash }) => <li key={id} className="flex items-center gap-2">
                <svg aria-hidden="true" width="24" height="8">
                  <line x1="0" x2="24" y1="4" y2="4" stroke={color} strokeWidth="2" strokeDasharray={dash} />
                </svg>
                {name}
              </li>)}
            </ul>
            <ProgressionChart rounds={rounds} series={visible} metric={metric} roundIndex={roundIndex} />
            {coverage < rounds.length && <p className="text-sm text-muted-foreground">
              Stored standings cover {coverage} of {rounds.length} completed rounds.
            </p>}
          </div>
          <div className="min-w-0 space-y-3 xl:border-l xl:pl-5">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={roundId} className="text-sm text-muted-foreground">After round</label>
              <select id={roundId} value={activeRound.round} className="min-h-9 max-w-full rounded-sm border bg-background px-2 text-sm"
                onChange={event => setRound(Number(event.target.value))}>
                {rounds.map(item => <option key={item.round} value={item.round}>{item.round} · {item.name}</option>)}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-y text-left text-sm">
                <caption className="sr-only">Championship comparison after {activeRound.name}</caption>
                <thead className="border-b text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 font-medium">{kind === "drivers" ? "Driver" : "Constructor"}</th>
                    {["Pos.", "Points", "Gained", "To leader"].map(label => (
                      <th key={label} scope="col" className="px-1 py-2 text-right font-medium sm:px-3">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visible.map(entry => {
                    const sample = entry.samples[roundIndex];
                    return (
                      <tr key={entry.id}>
                        <th scope="row" className="py-2 font-medium">{entry.name}</th>
                        {[format(sample?.position, "position"), format(sample?.points, "points"),
                          format(sample?.gained, "gained"), format(sample?.gap, "points")].map((value, index) => (
                          <td key={index} className="px-1 text-right font-mono sm:px-3">{value}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Points gained are the change between round standings and can include sprint points and championship adjustments. A dash indicates unavailable data.
            </p>
          </div>
        </div>
      ) : <p className="text-sm text-muted-foreground">Select an entry to view its progression.</p>}
    </div>
  );
}

function format(value: number | null | undefined, metric: Metric) {
  if (value == null) return "—";
  if (metric === "position") return `P${value}`;
  return metric === "gained" ? signed.format(value) : number.format(value);
}

function ProgressionChart({ series, rounds, metric, roundIndex }: {
  series: ChartEntry[];
  rounds: Progression["rounds"];
  metric: Metric;
  roundIndex: number;
}) {
  const values = series.flatMap(entry => entry.samples.flatMap(sample => sample?.[metric] ?? []));
  if (!values.length) return <p className="border-y py-4 text-sm text-muted-foreground">No recorded values for this comparison.</p>;

  const position = metric === "position";
  const min = position ? 1 : Math.min(0, ...values);
  const max = Math.max(min + 1, 0, ...values);
  const step = Math.max(1, Math.ceil((max - min) / 4));
  const ticks = [...new Set([min, ...Array.from({ length: 3 }, (_, index) => min + (index + 1) * step)
    .filter(value => value < max), max])];
  const width = 720;
  const height = 230;
  const left = 62;
  const right = width - 34;
  const x = (index: number) => rounds.length === 1 ? (left + right) / 2 : left + index * (right - left) / (rounds.length - 1);
  const y = (value: number) => 20 + (position ? value - min : max - value) / (max - min) * 172;
  const label = metrics.find(option => option.id === metric)?.label;
  const labelInterval = Math.ceil(rounds.length / 10);
  return (
    <div className="overflow-x-auto" role="region" aria-label="Progression chart" tabIndex={0}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[420px] max-w-5xl" role="img" aria-label={`${label} by round. The round selector below shows exact values.`}>
        {ticks.map(tick => (
          <g key={tick}>
            <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--border)" />
            <text x={left - 10} y={y(tick)} dy=".35em" textAnchor="end" className="fill-muted-foreground font-mono text-[13px]">
              {format(tick, metric)}
            </text>
          </g>
        ))}
        <line x1={x(roundIndex)} x2={x(roundIndex)} y1="20" y2="192" stroke="currentColor" opacity=".45" strokeDasharray="3 4" />
        {rounds.map(({ round }, index) => (index % labelInterval === 0 || index === rounds.length - 1 && index % labelInterval > 1) && (
          <text key={round} x={x(index)} y="215" textAnchor="middle" className="fill-muted-foreground font-mono text-[13px]">R{round}</text>
        ))}
        {series.map((entry) => (
          <g key={entry.id} stroke={entry.color} fill={entry.color}>
            {entry.samples.map((sample, index) => {
              const value = sample?.[metric];
              const previousRound = rounds[index - 1];
              const previous = previousRound?.round === rounds[index].round - 1 ? entry.samples[index - 1]?.[metric] : null;
              if (value == null) return null;
              return (
                <g key={rounds[index].round}>
                  {previous != null && <line x1={x(index - 1)} x2={x(index)} y1={y(previous)} y2={y(value)} strokeWidth="2"
                    strokeDasharray={entry.dash} />}
                  <circle cx={x(index)} cy={y(value)} r={roundIndex === index ? 5 : 3}>
                    <title>{entry.name} · R{rounds[index].round} · {format(value, metric)}</title>
                  </circle>
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
