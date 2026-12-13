export type TelemetrySession = { key: number; name: string };

export type TelemetryDriver = {
  number: number;
  name: string;
  color: string | null;
};

export type TimedLap = {
  number: number;
  duration: number;
  sectors: [number | null, number | null, number | null];
  pitOut: boolean;
};

export type TelemetrySample = {
  elapsed: number;
  speed: number | null;
  throttle: number | null;
  brake: number | null;
  gear: number | null;
};

export type ComparedLap = {
  driver: TelemetryDriver;
  lap: TimedLap;
  samples: TelemetrySample[];
  status: "available" | "missing" | "unavailable";
};

export type TelemetryComparison = { laps: [ComparedLap, ComparedLap] };
