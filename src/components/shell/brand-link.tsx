import Link from "next/link";

export function BrandLink() {
  return (
    <Link
      href="/"
      aria-label="APEX home"
      className="inline-flex w-fit items-center gap-2.5 rounded-sm"
    >
      <span
        aria-hidden="true"
        className="ml-1 inline-flex h-3.5 -skew-x-[25deg] gap-[3px] text-brand"
      >
        <span className="w-1 bg-current" />
        <span className="w-2.5 bg-current" />
      </span>
      <span className="font-display text-[1.85rem] leading-none font-bold tracking-[0.06em] italic">
        APEX
      </span>
    </Link>
  );
}
