import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Retention Desk · Reward & Performance Platform",
  description:
    "Retention performance and bonus explanations across H1, the H2 design preview, and Q3 2026.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <nav aria-label="Retention desk periods" className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-950 px-5 py-4 text-sm text-slate-300 sm:px-10">
          <a href="/q3" className="font-semibold tracking-widest text-slate-100">RETENTION DESK</a>
          <div className="flex flex-wrap items-center gap-5">
            <a href="/overview" className="hover:text-white">H1 · Back-pay record</a>
            <a href="/h2" className="hover:text-white">H2 · Design preview</a>
            <a href="/q3" className="rounded border border-emerald-700/60 bg-emerald-900/20 px-3 py-1.5 text-emerald-200">Q3 · Performance</a>
          </div>
        </nav>
        {children}
      </body>
    </html>
  );
}
