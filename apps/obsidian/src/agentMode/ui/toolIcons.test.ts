import { FileText, Hammer, Pencil } from "lucide-react";
import { pickToolIcon } from "@/agentMode/ui/toolIcons";

describe("toolIcons", () => {
  describe("pickToolIcon()", () => {
    it("maps the known vendor names and tool kinds to their icons", () => {
      expect(pickToolIcon({ vendorToolName: "Read" })).toBe(FileText);
      expect(pickToolIcon({ toolKind: "edit" })).toBe(Pencil);
    });

    it("falls back to the generic icon for names that name an inherited Object member, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      // Both names are open strings at this seam, and the icon tables are plain objects: a
      // name resolving to an inherited Object member ("constructor" and friends) would be
      // returned as an icon and crash the card that renders it.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      for (const key of ["constructor", "toString", "__proto__"]) {
        expect(pickToolIcon({ vendorToolName: key })).toBe(Hammer);
        expect(pickToolIcon({ toolKind: key })).toBe(Hammer);
      }
    });
  });
});
