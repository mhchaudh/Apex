import { ChevronDown } from "lucide-react";

type SeasonSelectorProps = {
  seasons: readonly { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
};

export function SeasonSelector({ seasons, value, onChange }: SeasonSelectorProps) {
  return (
    <div className="relative isolate inline-flex w-fit items-center">
      <select
        aria-label="Season"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 appearance-none rounded-md border bg-card pr-8 pl-3 text-sm font-medium transition-colors hover:border-muted-foreground/50"
      >
        {seasons.map(({ id, label }) => (
          <option key={id} value={id}>{label}</option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground"
      />
    </div>
  );
}
