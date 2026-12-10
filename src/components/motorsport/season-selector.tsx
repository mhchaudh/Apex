import { CalendarDays, ChevronDown } from "lucide-react";

type SeasonSelectorProps = {
  seasons: readonly { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
};

export function SeasonSelector({ seasons, value, onChange }: SeasonSelectorProps) {
  return (
    <label className="relative isolate inline-flex w-fit items-center">
      <CalendarDays
        aria-hidden="true"
        className="pointer-events-none absolute left-3 size-3.5 text-muted-foreground"
      />
      <span className="sr-only">Season</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 appearance-none rounded-lg border bg-card pr-8 pl-8 text-xs font-medium transition-colors hover:border-muted-foreground/50"
      >
        {seasons.map(({ id, label }) => (
          <option key={id} value={id}>{label}</option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground"
      />
    </label>
  );
}
