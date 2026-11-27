"use client";
import { usePathname } from "next/navigation";
const sections = [
  { href: "/summary", title: "Final summary", detail: "All results in one place" },
  { href: "/overview", title: "H1 · Q1 + Q2", detail: "Historical back-pay" },
  { href: "/h2", title: "H2 · Design", detail: "Proposal · simulation only" },
  { href: "/q3", title: "Q3 · Performance", detail: "July – September 2026" },
];
export default function DeskNavigation() {
  const pathname = usePathname();
  return <header className="desk-shell"><div className="desk-brand"><a href="/summary"><span className="desk-symbol" aria-hidden="true">R</span><span>RETENTION DESK<small>Performance & rewards · 2026</small></span></a><span className="desk-private">Internal workspace</span></div><nav aria-label="Retention desk periods" className="desk-navigation">{sections.map(s=><a key={s.href} href={s.href} aria-current={pathname===s.href?"page":undefined}><strong>{s.title}</strong><small>{s.detail}</small></a>)}</nav></header>;
}
