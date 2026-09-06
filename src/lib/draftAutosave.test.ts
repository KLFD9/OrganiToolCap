import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmptyChart } from "../templates/blank";
import { createDraftAutosave, documentChanged, type DraftState } from "./draftAutosave";

function state(dirty = true, session = 1): DraftState {
  const file = createEmptyChart();
  return { ...file, frames: file.frames, documentSession: session, isDirty: dirty, toFile: () => file };
}

afterEach(() => vi.useRealTimers());

describe("draft autosave", () => {
  it("cancels a pending recovery write after saving the file", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createDraftAutosave(save, vi.fn());
    const edited = state();
    controller.update(edited, state(false));
    controller.update({ ...edited, isDirty: false }, edited);
    await vi.runAllTimersAsync();
    expect(save).not.toHaveBeenCalled();
  });

  it("never writes an old pending draft over a newly opened document", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createDraftAutosave(save, vi.fn());
    const edited = state();
    controller.update(edited, state(false));
    controller.update(state(false, 2), edited);
    await vi.runAllTimersAsync();
    expect(save).not.toHaveBeenCalled();
  });

  it("captures the scheduled file and debounces edits without reacting to selection", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createDraftAutosave(save, vi.fn());
    const edited = state();
    controller.update(edited, state(false));
    const next = state();
    controller.update(next, edited);
    controller.update({ ...next }, next);
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledExactlyOnceWith(next.toFile());
  });

  it("reports storage failure and clears the warning after a later successful write", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockRejectedValueOnce(new Error("quota")).mockResolvedValue(undefined);
    const status = vi.fn();
    const controller = createDraftAutosave(save, status);
    const edited = state();
    controller.update(edited, state(false));
    await vi.runAllTimersAsync();
    expect(status).toHaveBeenLastCalledWith(true);
    controller.update(state(), edited);
    await vi.runAllTimersAsync();
    expect(status).toHaveBeenLastCalledWith(false);
  });

  it("ignores late completion of a disposed subscription", async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    const status = vi.fn();
    const controller = createDraftAutosave(() => new Promise<void>((resolve) => { finish = resolve; }), status);
    controller.update(state(), state(false));
    await vi.runAllTimersAsync();
    controller.dispose();
    finish();
    await Promise.resolve();
    expect(status).not.toHaveBeenCalled();
  });

  it("recognizes document switches even when the same file is reopened", () => {
    const initial = state(false);
    expect(documentChanged({ ...initial, documentSession: 2 }, initial)).toBe(true);
    expect(documentChanged({ ...initial }, initial)).toBe(false);
  });
});
