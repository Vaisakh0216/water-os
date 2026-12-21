"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { toggleLangAction } from "@/app/actions";

export function LangToggle({ label }: { label: string }) {
  const path = usePathname();
  const qs = useSearchParams().toString();
  return (
    <form action={toggleLangAction}>
      <input type="hidden" name="back" value={qs ? `${path}?${qs}` : path} />
      <button className="btn">{label}</button>
    </form>
  );
}
