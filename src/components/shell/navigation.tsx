"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  House,
  LayoutGrid,
  MessageSquare,
  Trophy,
} from "lucide-react";
import { intelligenceHrefFromPage } from "@/lib/ai/context";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home", icon: House },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/standings", label: "Standings", icon: Trophy },
  { href: "/grid", label: "Grid", icon: LayoutGrid },
  { href: "/insights", label: "Insights", icon: BarChart3 },
  { href: "/ai", label: "AI", icon: MessageSquare },
];

export function Navigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className={mobile ? "grid grid-cols-6 gap-0.5" : "flex h-full items-center gap-1 lg:gap-2"}
    >
      {links.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));

        return (
          <Link
            key={href}
            href={href === "/ai" ? intelligenceHrefFromPage(pathname) : href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center text-muted-foreground transition-colors hover:text-foreground",
              mobile
                ? "min-h-12 flex-col justify-center gap-1 rounded-sm text-[0.625rem] font-medium focus-visible:outline-offset-0"
                : "rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-offset-0",
              active && "font-semibold text-primary hover:text-primary",
              active && "bg-accent",
            )}
          >
            {mobile && <Icon aria-hidden="true" className="size-[1.125rem]" />}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
