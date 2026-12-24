import type { ReactNode } from "react";

export function SectionCard({
  eyebrow,
  title,
  children,
  className = "",
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel rounded-2xl p-5 sm:p-6 ${className}`}>
      <p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-sky-300">
        {eyebrow}
      </p>
      <h2 className="mb-5 text-xl font-bold tracking-tight text-slate-50">
        {title}
      </h2>
      {children}
    </section>
  );
}
