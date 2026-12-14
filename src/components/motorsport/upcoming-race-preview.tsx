"use client";

import { useState } from "react";
import Link from "next/link";
import type { RacePreviewData } from "@/lib/race-preview/data";
import type { RacePreviewAnalysis } from "@/lib/race-preview/generation";
import { sessionNames } from "./session-countdown";

const times = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
});

const forecastMessages = {
  "outside-range": "The published sessions are outside Open-Meteo’s 16-day forecast range.",
  "no-times": "A forecast needs published session start times.",
  "no-location": "Circuit coordinates are unavailable.",
  unavailable: "Open-Meteo returned no usable forecast for the published session times.",
};

export function UpcomingRacePreview({ season, race }: { season: string; race: string }) {
  const [preview, setPreview] = useState<{ data: RacePreviewData; analysis: RacePreviewAnalysis | null }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function requestPreview() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/race-preview?${new URLSearchParams({ season, race })}`, {
        method: "POST", signal: AbortSignal.timeout(58_000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "The weekend preview is unavailable.");
      setPreview(body);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The weekend preview is unavailable.");
    } finally {
      setPending(false);
    }
  }
  return (
    <section aria-label="Grand Prix preview" className="max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Weekend preview</h2>
        {(!preview || !preview.analysis) && <button type="button" onClick={() => void requestPreview()} disabled={pending}
          className="min-h-10 rounded-sm bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {pending ? "Preparing preview…" : preview ? "Retry AI briefing" : "Generate preview"}
        </button>}
      </div>
      {pending && <p role="status" className="text-sm text-muted-foreground">Checking race data and available forecasts…</p>}
      {error && <p role="alert" className="text-sm text-primary">{error}</p>}
      {preview && <PreviewDetails {...preview} />}
    </section>
  );
}

function PreviewDetails({ data, analysis }: { data: RacePreviewData; analysis: RacePreviewAnalysis | null }) {
  const { circuit, form, history, standings, forecast } = data;
  return (
    <div className="space-y-6">
      <section className="space-y-2 border-t pt-4">
        <h3 className="text-lg font-semibold">AI briefing</h3>
        {analysis ? <>
          <p className="text-sm leading-relaxed">{analysis.overview}</p>
          <p className="text-sm leading-relaxed">{analysis.strategy}</p>
          <p className="text-xs text-muted-foreground">Generated {times.format(new Date(analysis.generatedAt))}. Strategy scenarios are uncertain.</p>
        </> : <p className="text-sm text-muted-foreground">The AI briefing is unavailable. The race data and forecast are shown below.</p>}
      </section>
      <section className="space-y-2 border-t pt-4">
        <h3 className="text-lg font-semibold">Circuit</h3>
        <p className="text-sm">{circuit.name || "Circuit details unavailable"}{circuit.length !== null && ` · ${circuit.length} km`}</p>
        {circuit.detail && <p className="text-sm text-muted-foreground">{circuit.detail}</p>}
        {circuit.source && <a className="text-sm underline underline-offset-4" href={circuit.source}>Formula 1 circuit guide</a>}
        {history && <div className="pt-2 text-sm">
          <Link href={history.href} className="underline underline-offset-4">{history.season} {history.name} podium</Link>
          <p className="mt-1 text-muted-foreground">{history.places.map(place => `P${place.position} ${place.driver}`).join(" · ")}</p>
        </div>}
      </section>
      <section className="space-y-2 border-t pt-4">
        <h3 className="text-lg font-semibold">Drivers to watch</h3>
        {form.drivers.length ? <>
          <p className="text-sm">{form.drivers.map(([name, total]) => `${name} · ${total} ${total === 1 ? "podium" : "podiums"}`).join("  /  ")}</p>
          <p className="text-sm text-muted-foreground">Podiums across {form.races.length} recent {form.races.length === 1 ? "classification" : "classifications"}. Past form is a guide, and the upcoming lineup may differ.</p>
          {form.constructors.length > 0 && <p className="text-sm">Constructor podiums · {form.constructors.map(([name, total]) => `${name} ${total}`).join(" · ")}</p>}
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">{form.races.map(event =>
            <Link key={event.href} href={event.href} className="underline underline-offset-4">{event.season} {event.name}</Link>)}</p>
        </> : <p className="text-sm text-muted-foreground">Recent race form is unavailable.</p>}
        {standings && (standings.drivers.length > 0 || standings.constructors.length > 0) && (
          <div className="space-y-1 pt-2 text-sm">
            <p>{standings.season} championship standings</p>
            {[standings.drivers, standings.constructors].map((rows, index) => rows.length > 0 && (
              <p key={index} className="text-muted-foreground">{rows.map(entry => `P${entry.position} ${entry.name} · ${entry.points} pts`).join("  /  ")}</p>
            ))}
          </div>
        )}
      </section>
      <section className="space-y-2 border-t pt-4">
        <h3 className="text-lg font-semibold">Weather forecast</h3>
        {forecast.status === "available" ? <>
          <ul className="divide-y text-sm">
            {forecast.sessions.map(session => (
              <li key={session.kind} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{sessionNames[session.kind] ?? session.kind} · {times.format(new Date(session.hour))}</span>
                <span className="font-mono text-muted-foreground">
                  {[session.temperature !== null ? `${session.temperature}°C` : null,
                    session.precipitation !== null ? `${session.precipitation}% precipitation chance` : null].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Forecasts are uncertain. Values are for the hour containing each session start.
            {forecast.partial && " Some sessions have no forecast."}{" "}
            <a href="https://open-meteo.com/" className="underline underline-offset-4">Open-Meteo</a>
            {forecast.checkedAt && ` · checked ${times.format(new Date(forecast.checkedAt))}`}
          </p>
        </> : <p className="text-sm text-muted-foreground">{forecastMessages[forecast.status]}</p>}
      </section>
    </div>
  );
}
