import { cn } from "@/lib/utils";

describe("utils", () => {
  describe("cn()", () => {
    it("keeps each of the theme's font sizes beside a text color", () => {
      for (const size of ["tw-text-ui-smallest", "tw-text-ui-smaller", "tw-text-ui-small"]) {
        expect(cn(size, "tw-text-faint")).toBe(`${size} tw-text-faint`);
      }
    });
  });
});
