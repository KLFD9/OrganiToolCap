import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyChart } from "../templates/blank";

const table = vi.hoisted(() => ({ put: vi.fn(), get: vi.fn(), delete: vi.fn() }));
vi.mock("dexie", () => ({
  default: class {
    version() { return { stores: () => { Object.defineProperty(this, "drafts", { value: table }); } }; }
  },
}));
import { saveDraft, loadDraft, clearDraft } from "./db";

beforeEach(() => vi.resetAllMocks());

describe("draft storage", () => {
  it("serializes deletion behind a pending write", async () => {
    let finish!: () => void;
    table.put.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    const saving = saveDraft(createEmptyChart());
    const clearing = clearDraft();
    await Promise.resolve();
    expect(table.delete).not.toHaveBeenCalled();
    finish();
    await Promise.all([saving, clearing]);
    expect(table.delete).toHaveBeenCalledExactlyOnceWith("current");
  });

  it("continues after a failed write", async () => {
    table.put.mockRejectedValueOnce(new Error("quota"));
    await expect(saveDraft(createEmptyChart())).rejects.toThrow("quota");
    await clearDraft();
    expect(table.delete).toHaveBeenCalled();
  });

  it("validates persisted recovery data before returning it", async () => {
    table.get.mockResolvedValue({ id: "current", data: { format: "broken" }, savedAt: "2026-09-06" });
    await expect(loadDraft()).rejects.toThrow("Fichier non reconnu");
  });

  it("migrates old drafts through the file parser", async () => {
    table.get.mockResolvedValue({ id: "current", data: { ...createEmptyChart(), version: 1 }, savedAt: "2026-09-06" });
    expect((await loadDraft())?.data.version).toBe(2);
  });
});
