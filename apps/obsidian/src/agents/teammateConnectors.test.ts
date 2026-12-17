import { connectorTurnedOffText, isConnectorOff } from "@/agents/teammateConnectors";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/954";
const MERCURY = { id: "mercury", name: "Mercury" };

function teammate(
  slug: string,
  name: string,
  connectorsOff: { service: string; account?: string }[] = []
) {
  return { slug, name, connectorsOff };
}

describe("teammateConnectors", () => {
  describe("isConnectorOff()", () => {
    it("is true for a connector whose whole service the teammate has turned off", () => {
      expect(isConnectorOff(teammate("ada", "Ada", [{ service: "mercury" }]), "mercury")).toBe(
        true
      );
    });

    it("is false for a connector the teammate has not turned off", () => {
      expect(isConnectorOff(teammate("ada", "Ada", [{ service: "mercury" }]), "notion")).toBe(
        false
      );
    });

    it(`keeps the service on when only one of its accounts is off, since accounts are not told apart yet (${ISSUE})`, () => {
      const ada = teammate("ada", "Ada", [{ service: "mercury", account: "ops@x.com" }]);

      expect(isConnectorOff(ada, "mercury")).toBe(false);
    });
  });

  describe("connectorTurnedOffText()", () => {
    it("names the connector, the teammate, and the teammates who can use it", () => {
      const agents = [
        teammate("ada", "Ada", [{ service: "mercury" }]),
        teammate("leo", "Leo"),
        teammate("max", "Max", [{ service: "mercury" }]),
        teammate("zoe", "Zoe"),
      ];

      expect(connectorTurnedOffText(agents, "ada", MERCURY)).toBe(
        "Mercury is turned off for Ada. Don't call it again. These AI teammates can use Mercury: Leo, Zoe."
      );
    });

    it("points to a Copilot chat when no teammate can use the connector", () => {
      const agents = [teammate("ada", "Ada", [{ service: "mercury" }])];

      expect(connectorTurnedOffText(agents, "ada", MERCURY)).toBe(
        "Mercury is turned off for Ada. Don't call it again. A Copilot chat can use Mercury."
      );
    });

    it("is null when the teammate has the connector on, or no teammate has that slug", () => {
      const agents = [teammate("ada", "Ada", [{ service: "notion" }])];

      expect(connectorTurnedOffText(agents, "ada", MERCURY)).toBeNull();
      expect(connectorTurnedOffText(agents, "gone", MERCURY)).toBeNull();
    });
  });
});
