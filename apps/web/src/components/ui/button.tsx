"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  tone?: "primary" | "secondary" | "danger";
};

const tones = {
  primary: "border-sky-300/50 bg-sky-400 text-slate-950 hover:bg-sky-300",
  secondary: "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700",
  danger:
    "border-rose-400/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20",
};

export function Button(
  { children, className = "", tone = "primary", ...props }: ButtonProps,
) {
  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
        tones[tone]
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
