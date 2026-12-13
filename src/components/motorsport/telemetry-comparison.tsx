"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useSeason } from "@/components/preview/season-provider";
import { EmptyState } from "@/components/ui/empty-state";
import type { TelemetryComparison, TelemetryDriver, TelemetrySession, TimedLap } from "@/data/telemetry";

const TelemetryCharts = dynamic(() => import("./telemetry-charts").then(module => module.TelemetryCharts), {
  loading: () => <p role="status" className="text-sm text-muted-foreground">Loading charts…</p>,
});

function telemetryUrl(query: string, stage: string, extra: Record<string, string> = {}) {
  return `/api/telemetry?${query}&${new URLSearchParams({ stage, ...extra })}`;
}

function useTelemetry<T>(url: string | null) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ url: string; attempt: number; data?: T; error?: string }>();

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(62_000)]);

    async function load(endpoint: string) {
      try {
        const result = await fetch(endpoint, { signal });
        if (!result.ok) {
          const error = await result.json().catch(() => null);
          throw new Error(error?.error ?? "Historical telemetry could not be loaded.");
        }
        const data: T = await result.json();
        if (!controller.signal.aborted) setResponse({ url: endpoint, attempt, data });
      } catch (cause) {
        if (controller.signal.aborted) return;
        const error = signal.aborted ? "The historical request took too long."
          : cause instanceof Error ? cause.message : "Historical telemetry could not be loaded.";
        setResponse({ url: endpoint, attempt, error });
      }
    }

    void load(url);
    return () => controller.abort();
  }, [url, attempt]);

  const current = response?.url === url && response.attempt === attempt ? response : undefined;
  return { data: current?.data, error: current?.error, pending: Boolean(url && !current), retry: () => setAttempt(value => value + 1) };
}

function FetchStatus({ pending, error, retry, message }: {
  pending: boolean;
  error?: string;
  retry: () => void;
  message: string;
}) {
  if (pending) return <p role="status" className="text-sm text-muted-foreground">{message}</p>;
  if (!error) return null;
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {error} <button type="button" className="font-semibold text-foreground underline" onClick={retry}>Retry</button>
    </p>
  );
}

function Selection({ label, value, onChange, placeholder, children }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1 text-sm text-muted-foreground">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={event => onChange(event.target.value)}
        className="min-h-10 w-full rounded-sm border bg-background px-2 text-foreground">
        <option value="">{placeholder}</option>
        {children}
      </select>
    </div>
  );
}

export function TelemetryInsights() {
  const { season } = useSeason();
  return (
    <section aria-label="Telemetry comparison" className="border-t pt-6">
      <h2 className="font-display text-3xl leading-none font-semibold sm:text-4xl">
        Telemetry comparison
      </h2>
      <div className="mt-5">
        <WeekendTelemetry key={season.id} />
      </div>
    </section>
  );
}

function WeekendTelemetry() {
  const { season } = useSeason();
  const [meeting, setMeeting] = useState("");
  const weekends = season.source === "f1" ? season.races.filter(race =>
    race.meetingKey && race.status !== "upcoming" && race.status !== "cancelled") : [];
  if (!weekends.length) return <EmptyState title="No historical weekends" description="Telemetry requires a finished OpenF1 session in the selected season." />;

  return (
    <div className="space-y-4 pb-5">
      <div className="max-w-sm">
        <Selection label="Race weekend" placeholder="Select a Grand Prix" value={meeting} onChange={setMeeting}>
          {weekends.map(race => <option key={race.id} value={race.meetingKey}>{race.name}</option>)}
        </Selection>
      </div>
      {meeting && <SessionTelemetry key={meeting} query={new URLSearchParams({ season: season.id, meeting }).toString()} />}
    </div>
  );
}

function SessionTelemetry({ query }: { query: string }) {
  const [session, setSession] = useState("");
  const sessions = useTelemetry<TelemetrySession[]>(telemetryUrl(query, "sessions"));
  return (
    <div className="space-y-4">
      <FetchStatus {...sessions} message="Loading historical sessions…" />
      {sessions.data?.length === 0 && <EmptyState title="No historical sessions" description="This weekend has no sessions available in OpenF1’s historical feed yet." />}
      {Boolean(sessions.data?.length) && (
        <div className="max-w-sm">
          <Selection label="Session" placeholder="Select a session" value={session} onChange={setSession}>
            {sessions.data?.map(option => <option key={option.key} value={option.key}>{option.name}</option>)}
          </Selection>
        </div>
      )}
      {session && <DriverTelemetry key={session} query={`${query}&session=${session}`} />}
    </div>
  );
}

function DriverTelemetry({ query }: { query: string }) {
  const [driver, setDriver] = useState("");
  const [opponent, setOpponent] = useState("");
  const drivers = useTelemetry<TelemetryDriver[]>(telemetryUrl(query, "drivers"));
  const options = drivers.data ?? [];
  const driverOptions = (other: string) => options.map(option => (
    <option key={option.number} value={option.number} disabled={String(option.number) === other}>
      {option.name} · #{option.number}
    </option>
  ));

  return (
    <div className="space-y-4">
      <FetchStatus {...drivers} message="Loading session drivers…" />
      {drivers.data && options.length < 2 && <EmptyState title="Comparison unavailable" description="OpenF1 has fewer than two drivers listed for this session." />}
      {options.length >= 2 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Selection label="First driver" placeholder="Select a driver" value={driver} onChange={setDriver}>
            {driverOptions(opponent)}
          </Selection>
          <Selection label="Second driver" placeholder="Select a driver" value={opponent} onChange={setOpponent}>
            {driverOptions(driver)}
          </Selection>
        </div>
      )}
      {driver && opponent && <LapTelemetry key={`${driver}-${opponent}`} query={query} driver={driver} opponent={opponent} />}
    </div>
  );
}

function LapTelemetry({ query, driver, opponent }: { query: string; driver: string; opponent: string }) {
  const first = useTelemetry<TimedLap[]>(telemetryUrl(query, "laps", { driver }));
  const second = useTelemetry<TimedLap[]>(telemetryUrl(query, "laps", { driver: opponent }));
  const [lap, setLap] = useState("");
  const [opponentLap, setOpponentLap] = useState("");
  const [requested, setRequested] = useState<string | null>(null);
  const comparison = useTelemetry<TelemetryComparison>(requested);
  const selected = lap && opponentLap ? telemetryUrl(query, "comparison", { driver, opponent, lap, opponentLap }) : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <FetchStatus {...first} message="Loading first driver’s laps…" />
          {first.data && <LapSelection label="First driver’s lap" laps={first.data} value={lap} onChange={setLap} />}
        </div>
        <div className="space-y-2">
          <FetchStatus {...second} message="Loading second driver’s laps…" />
          {second.data && <LapSelection label="Second driver’s lap" laps={second.data} value={opponentLap} onChange={setOpponentLap} />}
        </div>
      </div>
      <button type="button" disabled={!selected || selected === requested && comparison.pending}
        className="min-h-10 rounded-sm bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        onClick={() => selected === requested ? comparison.retry() : setRequested(selected)}>
        Compare laps
      </button>
      {selected === requested && (
        <>
          <FetchStatus {...comparison} message="Loading telemetry for the selected laps…" />
          {comparison.data && <TelemetryResults comparison={comparison.data} />}
        </>
      )}
    </div>
  );
}

function LapSelection({ label, laps, value, onChange }: {
  label: string; laps: TimedLap[]; value: string; onChange: (lap: string) => void;
}) {
  if (!laps.length) return <p className="text-sm text-muted-foreground">{label} · No completed laps with usable timing.</p>;
  return (
    <Selection label={label} placeholder="Select a completed lap" value={value} onChange={onChange}>
      {laps.map(lap => <option key={lap.number} value={lap.number}>
        Lap {lap.number} · {formatTime(lap.duration)}{lap.pitOut ? " · Out lap" : ""}
      </option>)}
    </Selection>
  );
}

function formatTime(seconds: number | null) {
  if (seconds === null || seconds <= 0) return "—";
  const ms = Math.round(seconds * 1000);
  if (ms < 60_000) return `${(ms / 1000).toFixed(3)} s`;
  return `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(3).padStart(6, "0")}`;
}

function TelemetryResults({ comparison }: { comparison: TelemetryComparison }) {
  const { laps } = comparison;

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Lap and sector times</caption>
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              {["Driver", "Lap", "Sector 1", "Sector 2", "Sector 3", "Lap time"].map(label => (
                <th key={label} scope="col" className="px-2 py-2 font-medium first:pl-0">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {laps.map(({ driver, lap }) => (
              <tr key={driver.number}>
                <th scope="row" className="py-2 font-medium">{driver.name}</th>
                <td className="px-2 font-mono">{lap.number}</td>
                {[...lap.sectors, lap.duration].map((seconds, index) => (
                  <td key={index} className="px-2 font-mono whitespace-nowrap">{formatTime(seconds)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {laps.filter(lap => lap.status !== "available").map(({ driver, status }) => (
        <p key={driver.number} className="text-sm text-muted-foreground">
          {driver.name} · {status === "missing" ? "OpenF1 returned no telemetry for this lap." : "Telemetry could not be retrieved. Use Compare laps to retry."}
        </p>
      ))}
      {laps.some(lap => lap.samples.length > 0) && (
        <>
          <p className="text-sm text-muted-foreground">
            Aligned by elapsed time from each lap’s approximate start. Equal times can represent different points on track. Samples are shown at most twice per second, so brief input changes may be missed.
          </p>
          <TelemetryCharts laps={laps} />
        </>
      )}
    </div>
  );
}
