import { PreviewSeasonSelector } from "./preview-season";

type PageHeadingProps = {
  title: string;
  description?: string;
  showSeason?: boolean;
};

export function PageHeading({ title, description, showSeason = true }: PageHeadingProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 sm:mb-7">
      <div>
        <h1 className="text-3xl leading-none font-bold tracking-tight sm:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {showSeason && <PreviewSeasonSelector />}
    </div>
  );
}
