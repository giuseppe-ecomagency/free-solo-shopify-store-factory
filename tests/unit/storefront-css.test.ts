import { describe, expect, it } from "vitest";
import { BASE_CSS, BUTTON_CSS } from "../../src/lib/components/css";

describe("storefront CSS", () => {
  it("does not let the generic link colour override button colours", () => {
    // `.fs-root a` (0,1,1) used to beat `.fs-btn` (0,1,0): link-buttons got body-text colour on the brand colour.
    expect(BASE_CSS).not.toMatch(/(^|\n)\.fs-root a\{color/);
    expect(BASE_CSS).toContain(":where(.fs-root) a{color:inherit}");
    expect(BUTTON_CSS.solid).toContain("color:var(--fs-on-primary)");
  });
});
