import { parseChatTabsSnapshot } from "./chatTabs";

const TABS_ISSUE = "https://github.com/logancyang/obsidian-copilot/issues/2930";

const SNAPSHOT = {
  activeProjectId: "__global__",
  tabs: [
    {
      notePath: "copilot/chats/Plan the garden.md",
      projectId: "__global__",
      backendId: "claude",
      label: "Plan the garden",
      agentSlug: "nora",
    },
  ],
  selectedNotes: { __global__: "copilot/chats/Plan the garden.md" },
};

describe("chatTabs", () => {
  describe("parseChatTabsSnapshot()", () => {
    it(`reads back a saved snapshot unchanged (${TABS_ISSUE})`, () => {
      expect(parseChatTabsSnapshot(SNAPSHOT)).toEqual(SNAPSHOT);
    });

    it(`returns null for a missing or non-snapshot value, so nothing saved restores no tabs (${TABS_ISSUE})`, () => {
      expect(parseChatTabsSnapshot(undefined)).toBeNull();
      expect(parseChatTabsSnapshot(null)).toBeNull();
      expect(parseChatTabsSnapshot("tabs")).toBeNull();
      expect(parseChatTabsSnapshot({ ...SNAPSHOT, tabs: "none" })).toBeNull();
      expect(parseChatTabsSnapshot({ ...SNAPSHOT, selectedNotes: null })).toBeNull();
    });
  });
});
