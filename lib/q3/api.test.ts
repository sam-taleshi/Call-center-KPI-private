import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/q3/route";

const request=(query="")=>GET(new NextRequest(`https://retention.example/api/q3?${query}`));
describe("Q3 read-only API",()=>{
  it("serves the reconciled summary without exposing the client dataset",async()=>{
    const response=request(),data=await response.json();
    expect(response.status).toBe(200);
    expect(data.managers).toHaveLength(5);
    expect(data.totals.bonus).toBeCloseTo(2292.58508370932,7);
    expect(data.clients).toBeUndefined();
  });
  it("paginates and filters clients without including IB by default",async()=>{
    const data=await request("view=clients&manager=Lida&page=2").json();
    expect(data.page).toBe(2);
    expect(data.total).toBe(2275);
    expect(data.clients).toHaveLength(50);
    expect(data.clients.every((c:unknown[])=>c[0]==="Lida"&&c[7]!=="Yes")).toBe(true);
  });
  it("supports exact whale filtering and protects pagination from invalid input",async()=>{
    const data=await request("view=clients&whales=1&page=NaN").json();
    expect(data.page).toBe(1);
    expect(data.clients.length).toBeGreaterThan(0);
    expect(data.clients.every((c:unknown[])=>Math.abs(Number(c[5]))>50000)).toBe(true);
  });
  it("exports only the selected client population with opaque references",async()=>{
    const response=request("view=clients&manager=Lida&whales=1&export=1"),csv=await response.text();
    expect(response.headers.get("Content-Type")).toContain("text/csv");
    expect(csv).toContain('"Client reference"');
    expect(csv).toMatch(/C-[a-p]{8}/);
    expect(csv).not.toContain('"Radin"');
  });
  it("rejects invalid financial settings instead of returning misleading results",()=>{
    expect(request("target=0").status).toBe(400);
    expect(request("retentionFloor=.9&retentionTarget=.8").status).toBe(400);
    expect(request("conduct_Lida=.25").status).toBe(400);
  });
});
