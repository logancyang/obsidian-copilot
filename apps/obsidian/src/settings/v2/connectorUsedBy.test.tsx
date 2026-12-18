import { CustomAgentStore } from "@/agents/CustomAgentStore";
import { setCustomAgentsAccess } from "@/agents/testing/customAgentsAccess";
import { createFakeAgentVault } from "@/agents/testing/fakeAgentVault";
import { PluginProvider } from "@/contexts/PluginContext";
import type CopilotPlugin from "@/main";
import { connectorUsedBy, useConnectorUsedBy } from "@/settings/v2/connectorUsedBy";
import { act, renderHook, waitFor } from "@testing-library/react";
import * as obsidian from "obsidian";
import React from "react";

jest.mock("@/entitlement");

function seed(
  vault: ReturnType<typeof createFakeAgentVault>,
  slug: string,
  name: string,
  off = ""
) {
  vault.writeByHand(
    `copilot/teammates/${slug}/instructions.md`,
    `---\nname: ${name}\n${off ? `connectorsOff: '${off}'\n` : ""}---\nBody`
  );
}

async function startStore() {
  await setCustomAgentsAccess("team");
  const vault = createFakeAgentVault();
  seed(vault, "coco", "Coco");
  seed(vault, "leo", "Leo", '[{"service":"mercury"}]');
  const store = new CustomAgentStore(vault.app);
  await store.start();
  return { vault, store };
}

function users(usedBy: ReturnType<typeof connectorUsedBy>) {
  return usedBy?.users.map(({ key, name, on }) => [key, name, on]);
}

describe("connectorUsedBy", () => {
  describe("connectorUsedBy()", () => {
    it("lists every teammate, on unless it turned the connector off", async () => {
      const { store } = await startStore();

      expect(users(connectorUsedBy(store, store.getAgents(), "mercury"))).toEqual([
        ["coco", "Coco", true],
        ["leo", "Leo", false],
      ]);
      expect(users(connectorUsedBy(store, store.getAgents(), "notion"))).toEqual([
        ["coco", "Coco", true],
        ["leo", "Leo", true],
      ]);
    });

    it("turns the connector on or off for a teammate in its instructions.md", async () => {
      const { vault, store } = await startStore();
      const usedBy = connectorUsedBy(store, store.getAgents(), "mercury");

      usedBy?.setOn("coco", false);
      usedBy?.setOn("leo", true);

      await waitFor(() =>
        expect(store.getAgents().map(({ connectorsOff }) => connectorsOff)).toEqual([
          [{ service: "mercury" }],
          [],
        ])
      );
      expect(vault.readText("copilot/teammates/coco/instructions.md")).toContain(
        `connectorsOff: '[{"service":"mercury"}]'`
      );
    });

    it("says the change didn't save when the teammate's instructions.md is gone", async () => {
      const { store } = await startStore();
      const usedBy = connectorUsedBy(store, store.getAgents(), "mercury");
      jest.mocked(obsidian.Notice).mockClear();

      usedBy?.setOn("gone", false);

      await waitFor(() =>
        expect(jest.mocked(obsidian.Notice)).toHaveBeenCalledWith(
          "Couldn't change gone's connectors."
        )
      );
    });

    it("lists no one without teammates", () => {
      expect(connectorUsedBy(undefined, [], "mercury")).toBeUndefined();
    });
  });

  describe("useConnectorUsedBy()", () => {
    it("follows the plugin's teammates as their connectors change", async () => {
      const { store } = await startStore();
      const plugin = { customAgents: store } as unknown as CopilotPlugin;
      const { result } = renderHook(() => useConnectorUsedBy("mercury"), {
        wrapper: ({ children }) => <PluginProvider plugin={plugin}>{children}</PluginProvider>,
      });
      expect(users(result.current)).toEqual([
        ["coco", "Coco", true],
        ["leo", "Leo", false],
      ]);

      await act(() => store.setConnectorOn("leo", "mercury", true));

      expect(users(result.current)).toEqual([
        ["coco", "Coco", true],
        ["leo", "Leo", true],
      ]);
    });

    it("lists no one while teammates are locked (https://github.com/Brevilabs/obsidian-copilot-private/issues/950)", async () => {
      const { store } = await startStore();
      await act(() => setCustomAgentsAccess("free"));
      const plugin = { customAgents: store } as unknown as CopilotPlugin;

      const { result } = renderHook(() => useConnectorUsedBy("mercury"), {
        wrapper: ({ children }) => <PluginProvider plugin={plugin}>{children}</PluginProvider>,
      });

      expect(result.current).toBeUndefined();
    });
  });
});
