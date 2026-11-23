import raw from "@/data/q3/snapshot.json";
import type { Snapshot } from "./model";
export const snapshot = raw as unknown as Snapshot;
