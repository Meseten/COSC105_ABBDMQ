"use client";

import Image from "next/image";

/**
 * A cook's photo, or their initial on the paper tone when they have not
 * uploaded one. Sizes are pixel exact so rows never jump between the two.
 */
export default function Avatar({
  name,
  url,
  size = 32,
  className = "",
}: {
  name: string | null | undefined;
  url?: string | null;
  size?: number;
  className?: string;
}) {
  const label = (name ?? "?").trim().slice(0, 1).toUpperCase() || "?";
  const style = { width: size, height: size };

  if (url) {
    return (
      <Image
        src={url}
        alt={`${name ?? "Cook"} profile photo`}
        width={size * 2}
        height={size * 2}
        style={style}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={style}
      className={`flex shrink-0 items-center justify-center rounded-full bg-paper-deep font-bold text-mute ${className}`}
    >
      {label}
    </span>
  );
}
