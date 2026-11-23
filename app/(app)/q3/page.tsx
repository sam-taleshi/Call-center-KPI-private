import { snapshot } from "@/lib/q3/data";
import { calculate, DEFAULTS } from "@/lib/q3/model";
import Q3Dashboard from "./Q3Dashboard";
import "./q3.css";

export const metadata = {title:"Q3 2026 · Retention Desk",description:"Quarterly performance, bonus explanations and portfolio analysis."};
export default function Q3Page(){
  return <Q3Dashboard initial={calculate(snapshot,DEFAULTS)} comparison={snapshot.comparison}
    source={{title:snapshot.sourceTitle,url:snapshot.sourceUrl,exported:snapshot.exportedAt,imported:snapshot.importedAt,clients:snapshot.clients.length}}/>;
}
