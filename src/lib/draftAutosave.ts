import type { OrgChartFile } from "../types/orgchart";

export interface DraftState {
  documentSession: number;
  isDirty: boolean;
  meta: OrgChartFile["meta"];
  templateId: string;
  theme: OrgChartFile["theme"];
  nodes: OrgChartFile["nodes"];
  edges: OrgChartFile["edges"];
  layout: OrgChartFile["layout"];
  frames: OrgChartFile["frames"];
  toFile: () => OrgChartFile;
}

export function documentChanged(current: DraftState, previous: DraftState): boolean {
  return current.documentSession !== previous.documentSession ||
    current.meta !== previous.meta || current.templateId !== previous.templateId ||
    current.theme !== previous.theme || current.nodes !== previous.nodes ||
    current.edges !== previous.edges || current.layout !== previous.layout ||
    current.frames !== previous.frames;
}

/** Debounced recovery only. A file save or document switch invalidates pending work. */
export function createDraftAutosave(
  save: (file: OrgChartFile) => Promise<void>,
  onStatus: (failed: boolean) => void,
  delay = 1500,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let revision = 0;
  const cancel = () => {
    clearTimeout(timer);
    revision += 1;
  };
  return {
    update(current: DraftState, previous: DraftState) {
      if (!current.isDirty) {
        cancel();
        return;
      }
      if (!documentChanged(current, previous) && previous.isDirty) return;
      cancel();
      const scheduledRevision = revision;
      // toFile reads the live store: capture now, never after a document switch.
      const file = current.toFile();
      timer = setTimeout(() => {
        void Promise.resolve().then(() => save(file)).then(
          () => { if (revision === scheduledRevision) onStatus(false); },
          () => { if (revision === scheduledRevision) onStatus(true); },
        );
      }, delay);
    },
    dispose: cancel,
  };
}
