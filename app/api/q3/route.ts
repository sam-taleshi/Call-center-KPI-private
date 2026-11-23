import { NextRequest, NextResponse } from "next/server";
import { snapshot } from "@/lib/q3/data";
import { ALIASES, calculate, eligible, settingsFromParams } from "@/lib/q3/model";

export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  try {
    const p=request.nextUrl.searchParams, settings=settingsFromParams(p);
    if (p.get("view") !== "clients") return NextResponse.json(calculate(snapshot,settings));
    const query=(p.get("q")||"").toLowerCase().slice(0,120),alias=p.get("manager"),group=p.get("group");
    const clients=snapshot.clients.filter(c=>eligible(c,settings)&&(!alias||!ALIASES.includes(alias as typeof ALIASES[number])||c[0]===alias)&&
      (!query||[c[0],c[1],c[9],c[2]].join(" ").toLowerCase().includes(query))&&
      (!group||c[2]===group)&&(p.get("whales")!=="1"||Math.abs(c[5])>50000)).sort((a,b)=>Math.abs(b[5])-Math.abs(a[5])||a[1].localeCompare(b[1]));
    if(p.get("export")==="1") {
      const cell=(v:unknown)=>`"${String(v).replace(/"/g,'""')}"`;
      const csv=[['Manager','Client reference','Group','Money in','Money out','Net','Balance at export','IB account','Registered','Book'],...clients].map(r=>r.map(cell).join(",")).join("\r\n");
      return new NextResponse(csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=q3-2026-clients.csv"}});
    }
    const rawPage=Number(p.get("page")||1), pages=Math.max(1,Math.ceil(clients.length/50));
    const page=Number.isFinite(rawPage)?Math.min(pages,Math.max(1,Math.floor(rawPage))):1;
    return NextResponse.json({clients:clients.slice((page-1)*50,page*50),total:clients.length,page,pages});
  } catch(error) { return NextResponse.json({error:error instanceof Error?error.message:"Unable to load Q3."},{status:400}); }
}
