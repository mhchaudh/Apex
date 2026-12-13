const finishLabels: Readonly<Record<string, { label: string; description: string }>> = {
  R: { label: "DNF", description: "Did not finish" },
  W: { label: "WD", description: "Withdrawn" },
  D: { label: "DSQ", description: "Disqualified" },
  E: { label: "EX", description: "Excluded" },
  F: { label: "DNQ", description: "Did not qualify" },
  N: { label: "NC", description: "Not classified" },
  DNS: { label: "DNS", description: "Did not start" },
};

export function RaceFinish({ classification, status }: { classification: string; status: string | null }) {
  if (classification === "1" || classification === "2" || classification === "3") {
    const colour = ["gold", "silver", "bronze"][Number(classification) - 1];
    return <span className={`race-podium-position race-podium-${colour}`}>P{classification}</span>;
  }
  if (/^[0-9]+$/.test(classification)) return `P${classification}`;
  const code = /^(?:did not start|dns)$/i.test(status?.trim() ?? "") ? "DNS" : classification;
  const finish = Object.hasOwn(finishLabels, code) ? finishLabels[code] : undefined;
  return finish ? <abbr title={finish.description} className="no-underline">{finish.label}</abbr> : classification || "–";
}
