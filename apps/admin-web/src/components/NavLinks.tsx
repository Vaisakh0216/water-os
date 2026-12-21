"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ items, mobile = false }: { items: { href: string; label: string; icon: string }[]; mobile?: boolean }) {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  if (mobile) {
    return (
      <nav className="fixed inset-x-0 bottom-0 z-10 flex gap-1 overflow-x-auto rounded-t-3xl bg-surface p-2 shadow-[0_-6px_20px_#6f9cc033] md:hidden">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className={`grid min-h-11 flex-1 place-items-center rounded-2xl px-3 text-xs whitespace-nowrap ${on(i.href) ? "bg-sun font-bold" : ""}`}>
            {i.label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className="grid gap-1">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={on(i.href) ? "page" : undefined}
          className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 ${on(i.href) ? "bg-sun font-bold" : "opacity-75 hover:bg-tint hover:opacity-100"}`}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={i.icon} /></svg>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
