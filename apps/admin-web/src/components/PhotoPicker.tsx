"use client";

import { Icon } from "@water-os/ui";

/** A "choose photo" button that uploads as soon as a file is picked. */
export function PhotoPicker({ label }: { label: string }) {
  return (
    <label className="btn-primary cursor-pointer">
      <Icon name="upload" className="size-5" /> {label}
      <input
        type="file"
        name="image"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        onChange={(e) => e.currentTarget.files?.length && e.currentTarget.form?.requestSubmit()}
      />
    </label>
  );
}
