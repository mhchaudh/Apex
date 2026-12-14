const sessions = ["race", "qualifying", "sprint", "sprintQualifying", "sprintShootout", "practice1", "practice2", "practice3"] as const;

const strategyScenarios = ["compound", "pit_timing", "undercut", "pace", "counterfactual"] as const;

const fields = {
  scenario: { type: "string", enum: [...strategyScenarios] },
  subject: { type: "string", description: "Driver or constructor ID or name being asked about" },
  rival: { type: "string", description: "Explicit opposing driver or constructor, when mentioned" },
  season: { type: "integer", minimum: 1950, maximum: 2099, description: "Four-digit championship year" },
  round: { type: "integer", minimum: 1, maximum: 30 },
  session: { type: "string", enum: [...sessions] },
  driver: { type: "string", description: "Driver ID or name, using letters, digits, spaces, apostrophes, dots, or hyphens" },
  opponent: { type: "string", description: "Second driver ID or name" },
  constructor: { type: "string", description: "Constructor ID or name" },
  kind: { type: "string", enum: ["drivers", "constructors"] },
  lap: { type: "integer", minimum: 1, maximum: 150 },
  limit: { type: "integer", minimum: 1, maximum: 12 },
};

const definitions = {
  race_info: ["Race weekend, circuit and scheduled sessions", ["season", "round"], ["session"]],
  session_results: ["Classified session results in finishing order", ["season", "round", "session"], ["driver", "limit"]],
  driver_stats: ["Season totals and championship position for a driver", ["season", "driver"], []],
  constructor_stats: ["Season totals and championship position for a constructor", ["season", "constructor"], []],
  championship_standings: ["Official standings after the specified round or latest completed round", ["season", "kind"], ["round", "limit"]],
  tyre_strategy: ["Recorded tyre stints and measured clean-lap pace when available", ["season", "round"], ["driver", "limit"]],
  pit_stops: ["Recorded pit stops with separate stationary and pit-lane durations", ["season", "round"], ["driver", "lap", "limit"]],
  lap_time_analysis: ["Quickest recorded laps, optionally filtered by driver and lap number", ["season", "round"], ["driver", "lap", "limit"]],
  race_weather: ["Measured historical session weather summaries", ["season", "round"], ["session", "limit"]],
  race_timeline: ["Chronological recorded events in a completed Grand Prix", ["season", "round"], ["limit"]],
  driver_comparison: ["Compare published season totals for two different drivers", ["season", "driver", "opponent"], []],
  strategy_analysis: ["Analyse recorded tyre strategy, race context and clean-lap comparisons for a scenario", ["season", "round", "scenario", "subject"], ["rival", "lap"]],
  upcoming_race: ["Next announced Grand Prix and its published session schedule", ["season"], []],
} as const satisfies Record<string, readonly [string, readonly (keyof typeof fields)[], readonly (keyof typeof fields)[]]>;

export type ToolName = keyof typeof definitions;
export type ToolArgs = {
  season: number;
  scenario?: typeof strategyScenarios[number];
  subject?: string;
  rival?: string;
  round?: number;
  session?: typeof sessions[number];
  driver?: string;
  opponent?: string;
  constructor?: string;
  kind?: "drivers" | "constructors";
  lap?: number;
  limit?: number;
};

export type ToolRow = Record<string, string | number | boolean | null>;
export type ToolSource = {
  dataset: string;
  href: string | null;
  dataAsOf: string | null;
};
export type ToolData = { title: string; rows: ToolRow[]; source: ToolSource };
export type ToolResult = {
  tool: string;
  status: "ok" | "unavailable" | "invalid" | "error";
  synthetic: boolean;
  retrievedAt: string;
  data?: ToolData;
};
export type ToolRepository = {
  synthetic: boolean;
  read: (name: ToolName, args: ToolArgs) => Promise<ToolData | null>;
};

export const maxToolCalls = 3;
export const toolDeclarations = (Object.keys(definitions) as ToolName[]).map(name => {
  const [description, required, optional] = definitions[name];
  return {
    name, description,
    parametersJsonSchema: {
      type: "object",
      properties: Object.fromEntries([...required, ...optional].map(key => [key, fields[key]])),
      required: [...required],
      additionalProperties: false,
    },
  };
});

function validArgument(key: keyof ToolArgs, value: unknown) {
  const schema = fields[key];
  if ("minimum" in schema) {
    return typeof value === "number" && Number.isInteger(value) && value >= schema.minimum && value <= schema.maximum;
  }
  if (typeof value !== "string") return false;
  if ("enum" in schema) return (schema.enum as string[]).includes(value);
  return value.trim() === value && /^[\p{L}\d][\p{L}\p{M}\d _.'’-]{0,79}$/u.test(value);
}

export function validateToolArgs(name: string, value: unknown): ToolArgs | null {
  if (!Object.hasOwn(definitions, name) || !value || typeof value !== "object" || Array.isArray(value)) return null;
  const args = Object.entries(value);
  const [, required, optional] = definitions[name as ToolName];
  const allowed = new Set<keyof ToolArgs>([...required, ...optional]);
  if (!required.every(key => Object.hasOwn(value, key)) || !args.every(([key, item]) =>
    allowed.has(key as keyof ToolArgs) && validArgument(key as keyof ToolArgs, item))) return null;
  const checked = value as ToolArgs;
  if (checked.opponent && checked.opponent.toLowerCase() === checked.driver?.toLowerCase()) return null;
  if (checked.rival && checked.rival.toLowerCase() === checked.subject?.toLowerCase()) return null;
  return checked;
}

export async function executeTool(
  repository: ToolRepository, call: { name?: string; args?: unknown },
): Promise<ToolResult> {
  const tool = typeof call?.name === "string" ? call.name : "unknown";
  const args = validateToolArgs(tool, call?.args);
  const base = { tool: tool.slice(0, 64), synthetic: repository.synthetic, retrievedAt: new Date().toISOString() };
  if (!args) return { ...base, status: "invalid" };
  try {
    const result = await repository.read(tool as ToolName, args);
    if (!result?.rows.length) return { ...base, status: "unavailable" };
    const rows = result.rows.slice(0, args.limit ?? (tool === "strategy_analysis" ? 12 : 8)).map(row =>
      Object.fromEntries(Object.entries(row).slice(0, 10).map(([key, value]) => [
        key.slice(0, 48), typeof value === "string" ? value.slice(0, 200) : typeof value === "number" && !Number.isFinite(value) ? null : value,
      ])));
    return { ...base, status: "ok", data: { ...result, rows } };
  } catch {
    return { ...base, status: "error" };
  }
}

export async function executeToolCalls(repository: ToolRepository, calls: { name?: string; args?: unknown }[]) {
  return Promise.all(calls.slice(0, maxToolCalls).map(call => executeTool(repository, call)));
}
