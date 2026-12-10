import { PreviewSeasonSelector } from "./preview-season";

type PageHeadingProps = {
  title: string;
  description?: string;
  showSeason?: boolean;
};

export function PageHeading({ title, description, showSeason = true }: PageHeadingProps) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-3 gap-y-3 sm:mb-6">
      <div>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-[1.75rem]">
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
