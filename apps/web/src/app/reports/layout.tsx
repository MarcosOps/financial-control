import type { ReactNode } from "react";

// Reports depend on live ledger and historical-import data. Avoid retaining a
// pre-rendered client bundle after a local container update.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function ReportsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
