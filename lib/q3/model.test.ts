import { describe, expect, it } from "vitest";
import { snapshot } from "./data";
import { adjustedClientNet, calculate, DEFAULTS, eligible, settingsFromParams, type Settings } from "./model";

describe("Q3 source reconciliation",()=>{
  const result=calculate(snapshot,DEFAULTS);
  it("reproduces every manager's source score and quarterly bonus",()=>{
    for(const expected of snapshot.sourceScorecard){
      const actual=result.managers.find(m=>m.alias===expected.alias)!;
      expect(actual.finalScore).toBeCloseTo(expected.score,8);
      expect(actual.bonusRate).toBeCloseTo(expected.rate,10);
      expect(actual.bonus).toBeCloseTo(expected.bonus,7);
    }
    expect(result.totals.bonus).toBeCloseTo(2292.58508370932,7);
    expect(result.totals.rawNet).toBeCloseTo(2675465.7,2);
    expect(result.totals.adjustedNet).toBeCloseTo(2909580.25,2);
    expect(result.totals.active).toBe(10259);
    expect(result.differences).toEqual([]);
  });
  it("preserves all clients, unique opaque references and all 180 scenarios",()=>{
    expect(snapshot.clients).toHaveLength(11147);
    expect(new Set(snapshot.clients.map(c=>c[1])).size).toBe(11147);
    expect(snapshot.clients.every(c=>/^C-[a-p]{8}$/.test(c[1]))).toBe(true);
    expect(snapshot.scenarios).toHaveLength(180);
  });
  it("reconciles signed raw money and whale calculations for every imported scenario",()=>{
    for(const row of snapshot.scenarios){
      const s:Settings={...DEFAULTS,basis:row[1] as Settings["basis"],excludeIB:row[2]==="excl",whale:row[3]==="tail25"?"tail25":row[3]===0?"raw":row[3]===202500?"engine":String(row[3]) as Settings["whale"]};
      const clients=snapshot.clients.filter(c=>c[0]===row[4]&&eligible(c,s));
      expect(clients.reduce((sum,c)=>sum+c[5],0)).toBeCloseTo(Number(row[6]),2);
      expect(clients.reduce((sum,c)=>sum+adjustedClientNet(c[5],s),0)).toBeCloseTo(Number(row[5]),2);
      expect(clients.filter(c=>c[3]>0).length).toBe(row[11]);
    }
  });
});
describe("Q3 policy boundaries",()=>{
  it("retains negative net and applies the tail symmetrically",()=>{
    expect(adjustedClientNet(302500,DEFAULTS)).toBe(227500);
    expect(adjustedClientNet(-302500,DEFAULTS)).toBe(-227500);
    expect(adjustedClientNet(-10000,DEFAULTS)).toBe(-10000);
  });
  it("recomputes the per-client threshold when the target changes",()=>{
    const settings={...DEFAULTS,target:1000000};
    expect(adjustedClientNet(350000,settings)).toBe(275000);
    expect(calculate(snapshot,settings).threshold).toBe(250000);
  });
  it("keeps source count discrepancies visible in alternate scenarios",()=>{
    const result=calculate(snapshot,{...DEFAULTS,basis:"own",whale:"raw"});
    expect(result.differences.some(s=>s.startsWith("Lara:"))).toBe(true);
    expect(result.differences.some(s=>s.startsWith("Armin:"))).toBe(true);
  });
  it("applies conduct to score, preserving the source policy",()=>{
    const result=calculate(snapshot,{...DEFAULTS,conduct:{...DEFAULTS.conduct,Lida:.5}});
    expect(result.managers.find(m=>m.alias==="Lida")?.bonus).toBe(0);
  });
  it("rejects invalid targets, threshold order and salary input",()=>{
    expect(()=>calculate(snapshot,{...DEFAULTS,target:0})).toThrow();
    expect(()=>calculate(snapshot,{...DEFAULTS,retentionTarget:.6})).toThrow();
    expect(()=>settingsFromParams(new URLSearchParams("target=NaN"))).toThrow();
    expect(()=>settingsFromParams(new URLSearchParams("salary_Lara=-1"))).toThrow();
  });
});
