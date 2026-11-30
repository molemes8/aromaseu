import type { ReactNode } from "react";

export function PageHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-10 border-b border-areia pb-8">
      {eyebrow && (
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-oliva-profundo">
          {eyebrow}
        </p>
      )}
      <h1 className="font-serif text-4xl leading-tight text-cafe md:text-5xl">{title}</h1>
      {children && <div className="mt-4 max-w-2xl text-base text-cafe-suave">{children}</div>}
    </header>
  );
}
