import { describe, expect, it } from "vitest";
import { localImageSource } from "./localImage";

describe("localImageSource", () => {
  it.each(["data:image/png;base64,AAAA", "data:image/svg+xml,%3Csvg%3E"])(
    "conserve une image embarquée %s",
    (value) => expect(localImageSource(value)).toBe(value),
  );

  it.each(["https://example.test/logo.png", "//example.test/logo.png", "/logo.svg", "data:text/html,hello", "blob:https://example.test/id", undefined])(
    "ignore les sources non intégrées %s",
    (value) => expect(localImageSource(value)).toBeUndefined(),
  );
});
