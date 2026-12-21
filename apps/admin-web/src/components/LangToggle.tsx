"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Icon } from "@water-os/ui";
import { toggleLangAction } from "@/app/actions";

export function LangToggle({ label }: { label: string }) {
  const path = usePathname();
  const qs = useSearchParams().toString();
  return (
    <form action={toggleLangAction}>
      <input type="hidden" name="back" value={qs ? `${path}?${qs}` : path} />
      <button className="btn min-h-11"><Icon name="globe" className="size-4" /> {label}</button>
    </form>
  );
}
