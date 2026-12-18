import {
  connectorIdsOff,
  connectorRoutingLine,
  connectorTurnedOffText,
  isConnectorOff,
} from "@/agents/teammateConnectors";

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

  describe("connectorIdsOff()", () => {
    it("lists the services the teammate turned off whole, leaving out one-account entries", () => {
      expect(
        connectorIdsOff(
          teammate("leo", "Leo", [
            { service: "mercury" },
            { service: "notion", account: "me@x.com" },
            { service: "stripe" },
          ])
        )
      ).toEqual(["mercury", "stripe"]);
    });

    it("lists nothing for a teammate with every connector on", () => {
      expect(connectorIdsOff(teammate("coco", "Coco"))).toEqual([]);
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

  describe("connectorRoutingLine()", () => {
    const connectors = [MERCURY, { id: "notion", name: "Notion" }, { id: "slack", name: "Slack" }];

    it(`names each connected connector turned off for the teammate and the AI teammates who can use it (${ISSUE})`, () => {
      const ada = teammate("ada", "Ada", [{ service: "mercury" }, { service: "slack" }]);
      const others = [teammate("leo", "Leo"), teammate("max", "Max", [{ service: "slack" }])];

      expect(connectorRoutingLine(ada, others, connectors)).toBe(
        "These connectors are turned off for you: Mercury (AI teammates who can use it: Leo, Max); Slack (AI teammates who can use it: Leo). When the user needs one of them, tell them who can use it."
      );
    });

    it("points to a Copilot chat for a connector no other teammate can use", () => {
      const ada = teammate("ada", "Ada", [{ service: "mercury" }]);

      expect(
        connectorRoutingLine(ada, [teammate("leo", "Leo", [{ service: "mercury" }])], connectors)
      ).toBe(
        "These connectors are turned off for you: Mercury (no AI teammate can use it; a Copilot chat can). When the user needs one of them, tell them who can use it."
      );
    });

    it("is null when every connected connector is on, even if a connector that is not connected is off", () => {
      const ada = teammate("ada", "Ada", [{ service: "stripe" }]);

      expect(connectorRoutingLine(ada, [], connectors)).toBeNull();
    });
  });
});
