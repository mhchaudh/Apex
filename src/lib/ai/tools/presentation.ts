import type { ToolResult } from "./registry.ts";

function cell(value: string | number | boolean | null | undefined) {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value).replace(/[|\\]/g, "\\$&").replace(/[\r\n]+/g, " ");
}

export function renderFixtureResults(results: ToolResult[]) {
  const available = results.flatMap(result => result.data ? [result.data] : []);
  if (!available.length) {
    return "No matching synthetic data was returned. Try the **2099 Aurora Grand Prix (round 1)**, **Mira Vale**, or **Remy Cross**.";
  }

  const strategy = results.find(result => result.tool === "strategy_analysis" && result.data)?.data;
  if (strategy) {
    const headings = [
      ["Observed", "Observed facts"], ["Calculated", "Calculated statistics"],
      ["Documented", "Documented team explanations"], ["Interpretation", "Plausible interpretations"],
    ];
    const sections = headings.flatMap(([section, heading]) => {
      const rows = strategy.rows.filter(row => row.Section === section);
      if (!rows.length) return [];
      const items = rows.map(row => `- **${cell(row.Measure)}**${row.Value == null ? "" : `: ${cell(row.Value)}`} · ${cell(row.Detail)}`);
      return [`### ${heading}\n\n${items.join("\n")}`];
    });
    return ["**Synthetic strategy preview** · Aurora Grand Prix data is fictional.", ...sections,
      "Private team reasoning, tyre inventory and internal predictions are unavailable.",
      `${strategy.source.dataset} · Snapshot ${strategy.source.dataAsOf ?? "unavailable"}`].join("\n\n");
  }

  const sections = available.map(({ title, rows, source }) => {
    const columns = Object.keys(rows[0]);
    const header = `| ${columns.map(cell).join(" | ")} |`;
    const separator = `| ${columns.map(() => "---").join(" | ")} |`;
    const body = rows.map(row => `| ${columns.map(column => cell(row[column])).join(" | ")} |`);
    return [`**${title.charAt(0).toUpperCase() + title.slice(1)}**`, "", header, separator, ...body,
      "", `${source.dataset} · Snapshot ${source.dataAsOf ?? "unavailable"}`].join("\n");
  });
  const unavailable = results.length - available.length;
  return ["**Synthetic preview** · These figures are fictional.", ...sections,
    ...(unavailable ? ["Some requested information was unavailable."] : [])].join("\n\n");
}
