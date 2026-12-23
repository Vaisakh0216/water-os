"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@water-os/ui";

export function NavLinks({ items, mobile = false }: { items: { href: string; label: string; icon: IconName }[]; mobile?: boolean }) {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  if (mobile) {
    return (
      <nav className="fixed inset-x-0 bottom-0 z-10 flex gap-1 overflow-x-auto border-t border-rule bg-surface px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden">
        {items.map((i) => (
          <Link key={i.href} href={i.href} aria-current={on(i.href) ? "page" : undefined}
            className={`grid min-h-13 min-w-16 flex-1 place-items-center gap-0.5 rounded-2xl px-2 text-[11px] whitespace-nowrap ${on(i.href) ? "font-medium text-brand" : "text-mute"}`}>
            <Icon name={i.icon} className="size-6" />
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
          className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 ${on(i.href) ? "bg-brand font-medium text-white shadow-[0_8px_20px_#3b8fd640]" : "text-mute hover:bg-tint hover:text-ink"}`}>
          <Icon name={i.icon} className="size-5" />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
