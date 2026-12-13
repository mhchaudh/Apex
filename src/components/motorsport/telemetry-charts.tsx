"use client";

import { useId } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ComparedLap, TelemetrySample } from "@/data/telemetry";

const metrics = [
  { key: "speed", label: "Speed", unit: "km/h", step: false },
  { key: "throttle", label: "Throttle", unit: "%", domain: [0, 100] as [number, number], step: false },
  { key: "brake", label: "Braking", unit: "", domain: [0, 1] as [number, number], ticks: [0, 1], step: true },
  { key: "gear", label: "Gear", unit: "", step: true },
] as const;

export function TelemetryCharts({ laps }: { laps: [ComparedLap, ComparedLap] }) {
  const syncId = useId();
  const lapSamples = laps.map(lap => new Map(lap.samples.map(sample => [sample.elapsed, sample])));
  const last = Math.max(...laps.map(lap => lap.lap.duration));
  const data = Array.from({ length: Math.floor(last * 2) + 1 }, (_, index) => {
    const elapsed = index / 2;
    return { elapsed, first: lapSamples[0].get(elapsed), second: lapSamples[1].get(elapsed) };
  });
  const names = laps.map(({ driver, lap }) => `${driver.name} · L${lap.number}`);
  const colors = [laps[0].driver.color ?? "#64d8c9", laps[1].driver.color ?? "#ff9b74"];
  const traces = ["first", "second"] as const;

  return (
    <div className="space-y-4">
      <ul aria-label="Telemetry chart legend" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {names.map((name, index) => (
          <li key={name} className="flex items-center gap-2">
            <svg aria-hidden="true" width="26" height="8">
              <line x1="0" x2="26" y1="4" y2="4" stroke={colors[index]} strokeWidth="2" strokeDasharray={index ? "5 3" : undefined} />
            </svg>
            {name}
          </li>
        ))}
      </ul>
      <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
        {metrics.map(metric => {
          const available = laps.some(lap => lap.samples.some(sample => sample[metric.key] !== null));
          const display = (value: number) => metric.key === "brake" ? (value ? "On" : "Off") : String(value);
          const timing = (sample: TelemetrySample | undefined) => sample?.[metric.key] ?? null;

          return (
            <section key={metric.key} aria-label={metric.label} className="min-w-0 border-t pt-2">
              <h3 className="text-sm font-semibold">{metric.label}{metric.unit && ` (${metric.unit})`}</h3>
              {available ? (
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <LineChart data={data} syncId={syncId} margin={{ top: 12, right: 18, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis type="number" dataKey="elapsed" domain={[0, last]} tickFormatter={value => `${value}s`}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} minTickGap={20} />
                      <YAxis width={35} domain={"domain" in metric ? metric.domain : undefined}
                        ticks={"ticks" in metric ? [...metric.ticks] : undefined} tickFormatter={display}
                        allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                      <Tooltip labelFormatter={value => `${value} s elapsed`}
                        formatter={(value, name) => [typeof value === "number" ? `${display(value)}${metric.unit ? ` ${metric.unit}` : ""}` : "—", name]}
                        contentStyle={{ background: "var(--background)", borderColor: "var(--border)", fontSize: 12 }}
                        labelStyle={{ color: "var(--foreground)" }} />
                      {traces.map((trace, index) => (
                        <Line key={trace} name={names[index]} dataKey={(point: typeof data[number]) => timing(point[trace])}
                          stroke={colors[index]} strokeDasharray={index ? "5 3" : undefined} strokeWidth={2}
                          dot={false} connectNulls={false} isAnimationActive={false} type={metric.step ? "stepAfter" : "linear"} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : <p className="py-4 text-sm text-muted-foreground">No recorded samples.</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
