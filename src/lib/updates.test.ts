import { describe, expect, it } from "vitest";
import { compareVersions, isUpdateAvailable } from "./updates";

describe("Android update versions", () => {
  it("offers 1.2.10 to a user who downloaded 1.2.9", () => {
    expect(isUpdateAvailable("1.2.9", "1.2.10")).toBe(true);
  });

  it("does not offer the same version again", () => {
    expect(isUpdateAvailable("2.0.0", "2.0.0")).toBe(false);
  });

  it("does not downgrade 3.0 to an older 2.9", () => {
    expect(isUpdateAvailable("3.0", "2.9")).toBe(false);
  });

  it("treats missing numeric versions as unknown instead of forcing an update", () => {
    expect(isUpdateAvailable(null, "1.0")).toBe(false);
    expect(isUpdateAvailable("1.0", null)).toBe(false);
    expect(isUpdateAvailable("unknown", "latest")).toBe(false);
  });

  it("compares numeric segments rather than alphabetical text", () => {
    expect(compareVersions("1.10.2", "1.9.9")).toBe(1);
    expect(compareVersions("v2.1", "2.1.0")).toBe(0);
  });
});
