// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { isCanvasShortcutTarget, isTextEditingTarget } from "./keyboardShortcuts";

function element(markup: string): Element {
  const container = document.createElement("div");
  container.innerHTML = markup;
  return container.querySelector("[data-target]")!;
}

describe("editor keyboard ownership", () => {
  it.each(["input", "textarea", "select"])("preserves native keys in %s", (tag) => {
    const target = element(`<div class="react-flow"><${tag} data-target></${tag}></div>`);
    expect(isTextEditingTarget(target)).toBe(true);
    expect(isCanvasShortcutTarget(target)).toBe(false);
  });

  it("preserves native undo in nested rich text", () => {
    const target = element('<div class="react-flow"><div contenteditable="true"><span data-target>Texte</span></div></div>');
    expect(isTextEditingTarget(target)).toBe(true);
    expect(isCanvasShortcutTarget(target)).toBe(false);
  });

  it.each(["button", "a", "div role='button'", "div role='slider'"])("preserves control navigation for %s within the canvas", (tag) => {
    const target = element(`<div class="react-flow"><${tag}><span data-target>Action</span></${tag.split(" ")[0]}></div>`);
    expect(isCanvasShortcutTarget(target)).toBe(false);
  });

  it("allows canvas surface and node focus", () => {
    expect(isCanvasShortcutTarget(element('<div data-editor-canvas data-target></div>'))).toBe(true);
    expect(isCanvasShortcutTarget(element('<div class="react-flow"><div class="react-flow__node" role="group" data-target></div></div>'))).toBe(true);
  });

  it("does not treat body, toolbar, or a missing focus as canvas focus", () => {
    expect(isCanvasShortcutTarget(document.body)).toBe(false);
    expect(isCanvasShortcutTarget(null)).toBe(false);
    expect(isCanvasShortcutTarget(element('<div role="toolbar"><button data-target>Enregistrer</button></div>'))).toBe(false);
  });

  it("excludes dialogs and hidden panels even when nested in the canvas", () => {
    expect(isCanvasShortcutTarget(element('<div class="react-flow"><div role="dialog"><div data-target></div></div></div>'))).toBe(false);
    expect(isCanvasShortcutTarget(element('<div class="react-flow"><aside inert><div data-target></div></aside></div>'))).toBe(false);
  });
});
