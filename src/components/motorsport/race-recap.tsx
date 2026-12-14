"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { RecapResponse } from "@/lib/race-recap/types";

const dates = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" });

export function CompletedRaceRecap({ season, race }: { season: string; race: string }) {
  const url = `/api/race-recap?${new URLSearchParams({ season, race })}`;
  const [result, setResult] = useState<RecapResponse>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data: RecapResponse = await response.json();
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setError("The recap is temporarily unavailable.");
      }
    })();
    return () => controller.abort();
  }, [url]);

  async function generate() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(url, { method: "POST", signal: AbortSignal.timeout(58_000) });
      if (!response.ok) throw new Error();
      setResult(await response.json());
    } catch {
      setError("The recap couldn’t be prepared. Try again shortly.");
    } finally {
      setPending(false);
    }
  }

  const recap = result?.recap;
  return (
    <section aria-labelledby="race-recap-title" className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="race-recap-title" className="text-lg font-semibold">Race recap</h2>
        {(result?.status === "ready" || result?.status === "outdated" || result?.status === "busy" ||
          result?.status === "unavailable" && recap || error) && (
          <button type="button" onClick={() => void generate()} disabled={pending}
            className="min-h-9 rounded-sm border px-3 text-sm font-semibold hover:bg-card disabled:opacity-50">
            {pending ? "Preparing…" : result?.status === "outdated" ? "Update recap" : result?.status === "ready" ? "Generate recap" : "Try again"}
          </button>
        )}
      </div>
      {pending && <p role="status" className="text-sm text-muted-foreground">Preparing the race recap…</p>}
      {error && <p role="alert" className="text-sm text-primary">{error}</p>}
      {!result && !error && <p role="status" className="text-sm text-muted-foreground">Checking for a saved recap…</p>}
      {result?.status === "waiting" && <p className="text-sm text-muted-foreground">A recap can be generated after the race results synchronize.</p>}
      {result?.status === "busy" && <p className="text-sm text-muted-foreground">A recap is already being prepared. Try again shortly.</p>}
      {result?.status === "outdated" && <p role="status" className="text-sm text-primary">Outdated · the synchronized race data has changed.</p>}
      {result?.status === "unavailable" && <p className="text-sm text-muted-foreground">
        {recap ? "AI analysis is unavailable. The confirmed facts are shown below." : "The recap service is unavailable."}
      </p>}
      {recap && (
        <>
          <p className="text-sm leading-relaxed">{recap.overview}</p>
          {result?.generatedAt && <p className="text-xs text-muted-foreground">Generated {dates.format(new Date(result.generatedAt))} Dubai time</p>}
          <details className="border-y">
            <summary className="cursor-pointer py-2 text-sm font-semibold">Full race analysis</summary>
            <div className="space-y-4 pb-3 text-sm">
              {[
                { title: "Key moments", rows: recap.moments, empty: "No key race-control events in the synchronized data." },
                { title: "Notable performances", rows: recap.performances, empty: "No additional performance figures available." },
                { title: "Recorded strategy", rows: recap.strategy, empty: "Tyre or pit-stop evidence is unavailable." },
                { title: "Championship implications", rows: recap.championship, empty: "No championship snapshot is synchronized for this round." },
              ].map(({ title, rows, empty }) => (
                <section key={title} className="space-y-1">
                  <h3 className="font-semibold">{title}</h3>
                  {rows.length ? <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                    {rows.map(text => <li key={text}>{text}</li>)}
                  </ul> : <p className="text-muted-foreground">{empty}</p>}
                </section>
              ))}
              {recap.interpretation && <section className="space-y-1">
                <h3 className="font-semibold">AI strategy interpretation</h3>
                <p className="text-muted-foreground">{recap.interpretation}</p>
                <p className="text-xs text-muted-foreground">Possible effects based on the recorded evidence. Team reasoning is unconfirmed.</p>
              </section>}
              <ul aria-label="Recap sources" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {recap.sources.map(source => (
                  <li key={source.href}><Link href={source.href} className="underline underline-offset-4">{source.label}</Link></li>
                ))}
              </ul>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
