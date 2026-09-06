/** Preserve native editing and control keys before handling document shortcuts. */
export function isTextEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, select, [role='textbox'], [role='combobox']")) return true;
  const editable = target.closest("[contenteditable]");
  return Boolean(editable && editable.getAttribute("contenteditable") !== "false");
}

/** Canvas commands must never consume keys from its embedded UI controls. */
export function isCanvasShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || isTextEditingTarget(target)) return false;
  if (target.closest("button, a, [role='button'], [role='menu'], [role='dialog'], [role='slider'], [inert]")) return false;
  return target.matches("[data-editor-canvas]") || Boolean(target.closest(".react-flow"));
}
