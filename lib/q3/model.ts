/** Q3 is an explicit policy version, separate from the frozen H1 engine. */
export const ALIASES = ["Lida", "Lara", "Radin", "Armin", "Mahya"] as const;
export type Alias = (typeof ALIASES)[number];
export type Basis = "full" | "own" | "existing";
export type WhaleRule = "tail25" | "engine" | "raw" | "25000" | "50000" | "100000";
export type Client = [Alias, string, string, number, number, number, number, string, string, string];
export interface Settings {
  basis: Basis; excludeIB: boolean; whale: WhaleRule;
  target: number; cap: number; power: number; retentionFloor: number;
  retentionTarget: number; repeatTarget: number;
  salaries: Record<Alias, number>; conduct: Record<Alias, number>;
}
export const DEFAULTS: Settings = {
  basis: "full", excludeIB: true, whale: "tail25", target: 810000,
  cap: .2, power: 1.5, retentionFloor: .6, retentionTarget: .9, repeatTarget: .7,
  salaries: { Lida: 1600, Lara: 1600, Radin: 1600, Armin: 1400, Mahya: 1400 },
  conduct: { Lida: 1, Lara: 1, Radin: 1, Armin: 1, Mahya: 1 },
};
export interface Metrics {
  alias: Alias; moneyIn: number; moneyOut: number; rawNet: number; adjustedNet: number;
  active: number; emptied: number; depositors: number; repeat: number;
  retention: number; repeatRate: number; moneyPoints: number; retentionPoints: number;
  repeatPoints: number; score: number; finalScore: number; conduct: number;
  salary: number; bonusRate: number; bonus: number;
}
export interface Comparison { alias: Alias; q2: number; own: number; existing: number; handover: number; newSignups: number }
export interface Snapshot {
  schemaVersion: number; period: string; exportedAt: string; importedAt: string;
  sourceTitle: string; sourceUrl: string; clients: Client[];
  scenarios: Array<Array<string | number>>; comparison: Comparison[];
  sourceScorecard: { alias: Alias; score: number; rate: number; bonus: number }[];
  notes: Record<string, string>;
}
export interface Summary {
  managers: Metrics[]; totals: { moneyIn: number; moneyOut: number; rawNet: number;
    adjustedNet: number; active: number; emptied: number; depositors: number; repeat: number;
    bonus: number; maxBonus: number };
  threshold: number; isBaseline: boolean; differences: string[];
}
const bound = (n: number) => Math.min(1, Math.max(0, n));
export function eligible(c: Client, s: Settings): boolean {
  return !(s.excludeIB && c[7] === "Yes") && (s.basis === "full" || c[9] === "Own") &&
    (s.basis !== "existing" || c[2] === "Existing client");
}
export function whaleThreshold(s: Settings): number {
  return s.whale === "raw" ? 0 : s.whale === "tail25" || s.whale === "engine" ? s.target * .25 : Number(s.whale);
}
export function adjustedClientNet(net: number, s: Settings): number {
  if (s.whale === "raw") return net;
  const threshold = whaleThreshold(s), abs = Math.abs(net);
  return Math.sign(net) * (Math.min(abs, threshold) + (s.whale === "tail25" ? Math.max(0, abs - threshold) * .25 : 0));
}
export function bonusRate(score: number, s: Settings): number {
  return score <= 60 ? 0 : s.cap * bound((score - 60) / 40) ** s.power;
}
/** Validate every setting at the boundary; a preview can never write pay data. */
export function validateSettings(s: Settings): void {
  const numbers = [s.target,s.cap,s.power,s.retentionFloor,s.retentionTarget,s.repeatTarget];
  if (numbers.some(n => !Number.isFinite(n)) || s.target <= 0 || s.cap < 0 || s.cap > .25 ||
      s.power <= 0 || s.retentionFloor < 0 || s.retentionTarget > 1 ||
      s.retentionFloor >= s.retentionTarget || s.repeatTarget <= 0 || s.repeatTarget > 1)
    throw new Error("Use a positive target and curve, cap 0–25%, and valid retention / repeat thresholds.");
  if (!["full","own","existing"].includes(s.basis) || !["tail25","engine","raw","25000","50000","100000"].includes(s.whale))
    throw new Error("Unknown portfolio or whale rule.");
  for (const alias of ALIASES) if (!Number.isFinite(s.salaries[alias]) || s.salaries[alias] < 0 ||
      ![0,.5,1].includes(s.conduct[alias])) throw new Error("Use non-negative salaries and conduct 0, 0.5, or 1.");
}
export function calculate(snapshot: Snapshot, s: Settings): Summary {
  validateSettings(s);
  const differences: string[] = [];
  const managers = ALIASES.map(alias => {
    const clients = snapshot.clients.filter(c => c[0] === alias && eligible(c,s));
    const mode = s.whale === "tail25" ? "tail25" : s.whale === "raw" ? "0" : s.whale === "engine" ? "202500" : s.whale;
    const key = `${s.basis}|${s.excludeIB ? "excl" : "incl"}|${mode}|${alias}`;
    const imported = snapshot.scenarios.find(r => r[0] === key);
    if (!imported) throw new Error(`No imported scenario for ${alias}.`);
    const sum = (i: 3 | 4 | 5) => clients.reduce((total,c) => total+c[i],0);
    const actualEmptied = clients.filter(c => c[4] < 0 && c[5] < 0 && c[6] <= 10).length;
    const active = Number(imported[9]), emptied = Number(imported[10]);
    if (emptied !== actualEmptied) differences.push(`${alias}: source counts ${emptied} emptied accounts; client rows imply ${actualEmptied}. Source count retained for reconciliation.`);
    const depositors = Number(imported[11]), repeat = Number(imported[12]);
    const retention = active ? 1-emptied/active : 0, repeatRate = depositors ? repeat/depositors : 0;
    // Source monetary cells are cents; round each manager's adjusted sum once.
    const adjustedNet = Math.round(clients.reduce((total,c) => total+adjustedClientNet(c[5],s),0)*100)/100;
    const moneyPoints = bound(adjustedNet/s.target)*100*40/85;
    const retentionPoints = bound((retention-s.retentionFloor)/(s.retentionTarget-s.retentionFloor))*100*30/85;
    const repeatPoints = bound(repeatRate/s.repeatTarget)*100*15/85;
    const score = moneyPoints+retentionPoints+repeatPoints, finalScore = score*s.conduct[alias];
    const rate = bonusRate(finalScore,s);
    return { alias, moneyIn: Math.round(sum(3)*100)/100, moneyOut: Math.round(sum(4)*100)/100,
      rawNet: Math.round(sum(5)*100)/100, adjustedNet, active, emptied, depositors, repeat,
      retention, repeatRate, moneyPoints, retentionPoints, repeatPoints, score, finalScore,
      conduct:s.conduct[alias],salary:s.salaries[alias],bonusRate:rate,bonus:rate*s.salaries[alias]*3 };
  });
  const total = (key: keyof Metrics) => managers.reduce((sum,m) => sum+Number(m[key]),0);
  return { managers, threshold:whaleThreshold(s), isBaseline:JSON.stringify(s) === JSON.stringify(DEFAULTS), differences,
    totals:{ moneyIn:total("moneyIn"),moneyOut:total("moneyOut"),rawNet:total("rawNet"),adjustedNet:total("adjustedNet"),
      active:total("active"),emptied:total("emptied"),depositors:total("depositors"),repeat:total("repeat"),bonus:total("bonus"),
      maxBonus:managers.reduce((sum,m)=>sum+m.salary*s.cap*3,0) } };
}
export function settingsFromParams(p: URLSearchParams): Settings {
  const s: Settings = { ...DEFAULTS, salaries:{...DEFAULTS.salaries},conduct:{...DEFAULTS.conduct} };
  if (p.has("basis")) s.basis = p.get("basis") as Basis;
  if (p.has("whale")) s.whale = p.get("whale") as WhaleRule;
  if (p.has("ib")) s.excludeIB = p.get("ib") !== "include";
  for (const key of ["target","cap","power","retentionFloor","retentionTarget","repeatTarget"] as const)
    if (p.has(key)) s[key] = Number(p.get(key));
  for (const a of ALIASES) {
    if (p.has(`salary_${a}`)) s.salaries[a] = Number(p.get(`salary_${a}`));
    if (p.has(`conduct_${a}`)) s.conduct[a] = Number(p.get(`conduct_${a}`));
  }
  validateSettings(s); return s;
}
export function settingsParams(s: Settings): URLSearchParams {
  const p = new URLSearchParams({basis:s.basis,whale:s.whale,ib:s.excludeIB?"exclude":"include"});
  for (const key of ["target","cap","power","retentionFloor","retentionTarget","repeatTarget"] as const) p.set(key,String(s[key]));
  for (const a of ALIASES) { p.set(`salary_${a}`,String(s.salaries[a]));p.set(`conduct_${a}`,String(s.conduct[a])); }
  return p;
}
