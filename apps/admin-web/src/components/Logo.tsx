import { Logo as Drop } from "@water-os/ui";

/** Water OS mark: a white drop on a blue tile. */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="grid flex-none place-items-center rounded-xl bg-brand" style={{ width: size, height: size }}>
      <Drop className="size-[70%]" />
    </span>
  );
}
