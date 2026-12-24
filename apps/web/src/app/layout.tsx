import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Financial Control | Forms demo",
  description: "Demo web da tela Forms do controle financeiro.",
};

export default function RootLayout(
  { children }: Readonly<{ children: ReactNode }>,
) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
