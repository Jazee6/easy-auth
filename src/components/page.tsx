import type { ReactNode } from "react";

/** The shared width of every panel page, so titles keep their place between pages. */
export function Page({ children }: { children: ReactNode }) {
  return <div className="flex w-full min-w-0 max-w-5xl flex-col gap-8">{children}</div>;
}

interface PageSectionProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

export function PageSection({ title, description, actions, children }: PageSectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-col gap-1">
          <h2 className="font-semibold tracking-tight">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
