import type { ConnectionState } from "@/connectors/connectionManager";
import type { CustomConnectorState } from "@/connectors/custom/customConnectors";
import { setUpConnectors } from "@/connectors/setUpConnectors";

function connection(id: string, serviceId: string): ConnectionState {
  return { id, serviceId, status: "connected" };
}

function custom(id: string, name: string, kind: "connected" | "off"): CustomConnectorState {
  return {
    config: { id, name, url: "https://example.com/mcp", headerNames: [] },
    status: kind === "off" ? { kind } : { kind, tools: [] },
  };
}

describe("setUpConnectors", () => {
  describe("setUpConnectors()", () => {
    it("lists each set-up service once, by name, with custom connectors that aren't turned off", () => {
      const listed = setUpConnectors(
        [
          connection("notion", "notion"),
          connection("mercury", "mercury"),
          connection("notion-2", "notion"),
        ],
        [custom("tracker", "Team tracker", "connected"), custom("old", "Old", "off")]
      );

      expect(listed.map(({ id, name }) => [id, name])).toEqual([
        ["mercury", "Mercury"],
        ["notion", "Notion"],
        ["tracker", "Team tracker"],
      ]);
      expect(listed[0].logoUrl).toMatch(/^https:\/\/images\.brevilabs\.com\/.+mercury/);
      expect(listed[2].logoUrl).toBeUndefined();
    });

    it("leaves out a connection to a service this catalog doesn't have", () => {
      expect(setUpConnectors([connection("gone", "gone")], [])).toEqual([]);
    });
  });
});
