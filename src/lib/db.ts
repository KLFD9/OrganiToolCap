import Dexie, { type Table } from "dexie";
import type { OrgChartFile } from "../types/orgchart";
import { parseOrgChartFile } from "./fileIO";

export interface DraftRecord {
  id: string;
  data: OrgChartFile;
  savedAt: string;
}

class OrgChartDB extends Dexie {
  drafts!: Table<DraftRecord, string>;

  constructor() {
    super("orgchart-builder");
    this.version(1).stores({
      drafts: "id",
    });
  }
}

export const db = new OrgChartDB();

export const DRAFT_ID = "current";

// Keep writes and deletes ordered even when a file save overlaps autosave.
let pending: Promise<unknown> = Promise.resolve();
function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation);
  pending = result.catch(() => undefined);
  return result;
}

export async function saveDraft(data: OrgChartFile): Promise<void> {
  await enqueue(() => db.drafts.put({ id: DRAFT_ID, data, savedAt: new Date().toISOString() }));
}

export async function loadDraft(): Promise<DraftRecord | undefined> {
  const draft = await enqueue(() => db.drafts.get(DRAFT_ID));
  if (!draft) return undefined;
  return { ...draft, data: parseOrgChartFile(JSON.stringify(draft.data)) };
}

export async function clearDraft(): Promise<void> {
  await enqueue(() => db.drafts.delete(DRAFT_ID));
}
