import { chatCardSlots, type ChatCardServices } from "@/agentMode/chatCardSlotOrder";
import { FEEDBACK_OFFER } from "@/agentMode/session/feedback/feedbackOffer";
import { AGENT_DRAFT_CARD } from "@/agents/agentMode/agentDraftCard";
import { CONNECTOR_CARDS } from "@/connectors/agentMode/connectorCards";

const SLOT_NAMES = new Map<string, string>([
  [FEEDBACK_OFFER.id, "feedback"],
  [CONNECTOR_CARDS.id, "connector"],
  [AGENT_DRAFT_CARD.id, "teammate draft"],
]);

const SERVICES: ChatCardServices = {
  openReportIssue: jest.fn(),
  turnOffFeedbackOffers: jest.fn(),
  connections: undefined,
  openCreateTeammate: jest.fn(),
  startTeammateChat: jest.fn(),
};

describe("chatCardSlotOrder", () => {
  describe("chatCardSlots()", () => {
    it("lists every chat card slot once, in the order cards placed after the same reply show, so a turn's feedback card comes before its connector and teammate draft cards (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
      expect(chatCardSlots(SERVICES).map((slot) => SLOT_NAMES.get(slot.key.id))).toEqual([
        "feedback",
        "connector",
        "teammate draft",
      ]);
    });

    it("returns a frozen list, so a pane cannot reorder the app's cards", () => {
      expect(Object.isFrozen(chatCardSlots(SERVICES))).toBe(true);
    });
  });
});
