import type { Metadata } from "next";
import { computeBackPay } from "@/lib/engine/score";
import { readH1Data } from "@/lib/ingest/h1";
import { BACKPAY_H1_SETTINGS, BACKPAY_MONTHS_MULTIPLIER } from "@/lib/config/defaults";
import { calculate, DEFAULTS } from "@/lib/q3/model";
import { snapshot } from "@/lib/q3/data";
export const metadata: Metadata = { title: "Final summary · Retention Desk" };
const money = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(v);
const num = (v: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);
const pct = (v: number) => `${num(v * 100)}%`;
const mean = (v: number[]) => v.reduce((a,b)=>a+b,0)/v.length;
type Detail = { name: string; score: number; rate: number; salary: number; payout: number; metrics: { label: string; actual: string; target: string; points: number; max: number }[] };
function Results({ rows, total, period, basis }: { rows: Detail[]; total: number; period: string; basis: string }) {
  return <><div className="sum-table-wrap"><table className="sum-table"><caption>{period} · final KPI and calculated bonus</caption><thead><tr><th scope="col">Manager</th><th scope="col">Final KPI / 100</th><th scope="col">Bonus / salary</th><th scope="col">Monthly salary</th><th scope="col">Calculated bonus</th></tr></thead><tbody>{rows.map(r=><tr key={r.name}><th scope="row">{r.name}</th><td><span className="sum-score">{num(r.score)}</span></td><td>{pct(r.rate)}</td><td>{money(r.salary)}</td><td className="sum-money">{money(r.payout)}</td></tr>)}</tbody><tfoot><tr><th scope="row" colSpan={4}>{period} total · {basis}</th><td>{money(total)}</td></tr></tfoot></table></div><div className="sum-details">{rows.map(r=><article className="sum-manager" key={r.name}><header><div><span className="sum-kicker">PARAMETER BREAKDOWN</span><h3>{r.name}</h3></div><strong>{num(r.score)}<small> / 100</small></strong></header><div className="sum-table-wrap"><table className="sum-table sum-metrics"><caption className="sr-only">{r.name} · {period} metric inputs and points</caption><thead><tr><th scope="col">Parameter</th><th scope="col">Actual input</th><th scope="col">Target / rule</th><th scope="col">Points</th></tr></thead><tbody>{r.metrics.map(m=><tr key={m.label}><th scope="row">{m.label}</th><td>{m.actual}</td><td>{m.target}</td><td>{num(m.points)} / {num(m.max)}</td></tr>)}</tbody></table></div><footer><span>Calculated bonus</span><strong>{money(r.payout)}</strong></footer></article>)}</div></>;
}
export default function SummaryPage() {
  const inputs = readH1Data();
  const bp = computeBackPay(inputs, BACKPAY_H1_SETTINGS, { multiplier: BACKPAY_MONTHS_MULTIPLIER });
  const q3 = calculate(snapshot, DEFAULTS);
  const h1rows: Detail[] = bp.agents.map(a=>{
    const source = inputs.filter(i=>i.key===a.key);
    return { name:a.name, score:a.avg_score, rate:a.monthly_bonus/a.monthly_salary, salary:a.monthly_salary,payout:a.backpay_total,metrics:[
      {label:"Net deposits · monthly mean",actual:money(mean(source.map(i=>i.retained_capital))),target:money(BACKPAY_H1_SETTINGS.TARGET_CAPITAL)+" / month",points:mean(a.months.map(m=>m.pillars.capital)),max:BACKPAY_H1_SETTINGS.WEIGHTS.capital},
      {label:"Retention · monthly mean",actual:pct(mean(source.map(i=>i.clients_start?i.active_clients_end/i.clients_start:0))),target:"End active / start clients · capped at 100%",points:mean(a.months.map(m=>m.pillars.retention)),max:BACKPAY_H1_SETTINGS.WEIGHTS.retention},
      {label:"Reactivated + redeposit · monthly mean",actual:num(mean(source.map(i=>i.reactivated+i.redeposit_clients))),target:num(BACKPAY_H1_SETTINGS.TARGET_ENGAGE)+" / month",points:mean(a.months.map(m=>m.pillars.engagement)),max:BACKPAY_H1_SETTINGS.WEIGHTS.engagement},
      {label:"Service activity",actual:"No usable feed",target:"Weight redistributed",points:0,max:0},
      {label:"Conduct multiplier",actual:`×${a.conduct_multiplier}`,target:"Agent conduct only",points:a.avg_score,max:100},
    ]};
  });
  const q3rows: Detail[] = q3.managers.map(m=>({name:m.alias,score:m.finalScore,rate:m.bonusRate,salary:m.salary,payout:m.bonus,metrics:[
    {label:"Net deposits · adjusted",actual:money(m.adjustedNet),target:money(DEFAULTS.target)+" / quarter",points:m.moneyPoints,max:100*40/85},
    {label:"Client retention",actual:`${pct(m.retention)} · ${num(m.active-m.emptied)} / ${num(m.active)}`,target:`${pct(DEFAULTS.retentionFloor)} floor · ${pct(DEFAULTS.retentionTarget)} target`,points:m.retentionPoints,max:100*30/85},
    {label:"Repeat depositors",actual:`${pct(m.repeatRate)} · ${num(m.repeat)} / ${num(m.depositors)}`,target:pct(DEFAULTS.repeatTarget),points:m.repeatPoints,max:100*15/85},
    {label:"Service activity",actual:"No usable feed",target:"Weight redistributed",points:0,max:0},
    {label:"Conduct multiplier",actual:`×${m.conduct}`,target:"Applied before bonus threshold",points:m.finalScore,max:100},
  ]}));
  return <main className="desk-summary">
    <header className="sum-hero"><div><span className="sum-kicker">2026 / EXECUTIVE SCORECARD</span><h1>The complete picture.</h1><p>Every period. Every manager. A consistent path from parameter inputs to the final KPI and calculated bonus.</p></div><span className="sum-status">Read-only · source baseline</span></header>
    <nav className="sum-periods" aria-label="Summary period directory">
      <a href="#h1"><span className="sum-period-label">H1 · Q1 + Q2</span><h2>Historical back-pay</h2><p>January – June · three managers</p><strong>{money(bp.totalCost)}</strong><small>Six-month calculated back-pay · provisional</small></a>
      <a href="/h2" className="sum-design"><span className="sum-period-label">H2 · DESIGN</span><h2>Policy design lab</h2><p>Forward compensation proposal</p><strong>Simulation only</strong><small>Based on H1 scores · no actual H2 payout</small></a>
      <a href="#q3"><span className="sum-period-label">Q3 · PERFORMANCE</span><h2>Quarterly results</h2><p>July – September · five managers</p><strong>{money(q3.totals.bonus)}</strong><small>Three-month calculated bonus · source baseline</small></a>
    </nav>
    <aside className="sum-notice"><strong>Same structure. Period-specific policies.</strong><p>H1 is a historical catch-up calculation; Q3 uses a quarterly performance curve. Their amounts and scores should not be treated as like-for-like growth. H2 Design is a proposal, not another set of actual results. Calculated amounts do not mean approved or paid.</p></aside>
    <section id="h1" className="sum-section"><header className="sum-section-header"><div><span className="sum-kicker">H1 · Q1 + Q2 / JANUARY – JUNE</span><h2>Historical back-pay</h2><p>Monthly inputs → monthly pillar points → average KPI → six-month back-pay.</p></div><a className="sum-link" href="/overview">Open H1 detail</a></header>
      <div className="sum-policy"><span><b>Scored data</b>February – June</span><span><b>Bonus rule</b>Linear · {pct(BACKPAY_H1_SETTINGS.CEILING_PCT)} ceiling</span><span><b>Payment multiplier</b>×{bp.multiplier} months</span><span><b>Status</b>{bp.authorized?"Authorized":"Pending CEO sign-off"}</span></div>
      <p className="sum-footnote">January has no retention data. The February–June average stands in for January, with the existing ×6 payment multiplier. Q1 and Q2 therefore remain one H1 back-pay statement; no separate quarterly payouts are invented. Armin and Mahya are excluded from H1 because they do not have continuous history.</p>
      <Results rows={h1rows} total={bp.totalCost} period="H1" basis="six months" />
      <p className="sum-footnote">Parameter points are monthly averages on the original 40 / 30 / 15 scales. The final KPI is (capital + retention + engagement) / 85 × 100, then conduct. Each month is capped before averaging: points cannot be reconstructed by applying the cap to the mean input. H1 targets are the original catch-up placeholders, retained unchanged. Conduct-row points show the final KPI after the multiplier, not an additional pillar.</p>
    </section>
    <section id="q3" className="sum-section"><header className="sum-section-header"><div><span className="sum-kicker">Q3 / JULY – SEPTEMBER</span><h2>Quarterly performance</h2><p>Quarter inputs → weighted parameter points → final KPI → quarterly bonus.</p></div><a className="sum-link" href="/q3">Open Q3 detail</a></header>
      <div className="sum-policy"><span><b>Book scope</b>Own + handover · exclude IB</span><span><b>Bonus rule</b>{pct(DEFAULTS.cap)} cap · power {DEFAULTS.power}</span><span><b>Bonus threshold</b>60 / 100</span><span><b>Payment multiplier</b>×3 months</span></div>
      <p className="sum-footnote">Whale threshold: {money(q3.threshold)} with 25% of the signed tail retained. Scores and bonuses below reproduce the imported source baseline; settings changed in the Q3 simulation do not overwrite this final summary.</p>
      <Results rows={q3rows} total={q3.totals.bonus} period="Q3" basis="three months" />
      <p className="sum-footnote">Q3 points already include service-activity redistribution (47.06 / 35.29 / 17.65 maxima). Bonus = salary × 3 × cap × ((final KPI − 60) / 40)^power, bounded to the valid range; no bonus at or below 60. Exported {snapshot.exportedAt}. Source limitations and reconciliation notes remain available in Q3 → Data & sources.</p>
    </section>
    <footer className="sum-footer"><span>RETENTION DESK / 2026</span><span>USD · Read-only calculations · Historical policies preserved</span></footer>
  </main>;
}
