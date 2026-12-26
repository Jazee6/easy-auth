import type { ReactNode } from "react";

/** The printed strip at the top of an identity document, with the holder's emblem on its edge. */
export function DocumentBand({ emblem }: { emblem: ReactNode }) {
  return (
    <div aria-hidden="true" className="relative h-24 border-b bg-primary/5">
      <div className="guilloche absolute inset-0 opacity-70" />
      <span className="absolute -bottom-6 left-(--card-spacing) flex size-12 items-center justify-center rounded-full border bg-card text-lg font-semibold text-primary ring-4 ring-card [&_svg]:size-6">
        {emblem}
      </span>
    </div>
  );
}
