import type { ChatStateKey } from "@/agentMode/session/chatExtension";
import type { AgentChatMessage } from "@/agentMode/session/types";
import { fireEvent, render, screen } from "@testing-library/react";
import React, { useContext } from "react";
import {
  ChatCardSlotsContext,
  defineChatCardSlot,
  findTrailingCardIndex,
  NO_PLACED_CHAT_CARDS,
  placeChatCards,
} from "./chatCards";

jest.mock("@/constants", () => ({ USER_SENDER: "user" }));

const NO_CHAT_STATES = Object.freeze({});

function message(id: string, sender: "user" | "AI"): AgentChatMessage {
  return { id, sender, message: id, timestamp: null, isVisible: true };
}

const TRANSCRIPT = [
  message("user-1", "user"),
  message("ai-1", "AI"),
  message("user-2", "user"),
  message("ai-2a", "AI"),
  message("ai-2b", "AI"),
  message("user-3", "user"),
  message("ai-3", "AI"),
];

const NOTES: ChatStateKey<readonly { id: string; after: string }[]> = Object.freeze({
  id: "notes",
  initial: [],
});

const NOTES_SLOT = defineChatCardSlot({
  key: NOTES,
  place: (notes) => notes.map(({ id, after }) => ({ id, afterUserMessageId: after })),
  render: (_notes, cardId) => <div>card {cardId}</div>,
});

const NO_CARD_ACTIONS = () => {};

describe("chatCards", () => {
  describe("findTrailingCardIndex()", () => {
    it("places a card after the last reply of the turn that raised it", () => {
      expect(findTrailingCardIndex(TRANSCRIPT, "user-2")).toBe(4);
    });

    it("places a card at the end while the raising turn is still the latest", () => {
      expect(findTrailingCardIndex(TRANSCRIPT.slice(0, 5), "user-2")).toBe(4);
    });

    it("places a card at the end when the raising message is no longer in the transcript", () => {
      expect(findTrailingCardIndex(TRANSCRIPT.slice(0, 2), null)).toBe(1);
    });

    it("finds no place in an empty transcript", () => {
      expect(findTrailingCardIndex([], "user-2")).toBe(-1);
    });
  });

  describe("placeChatCards()", () => {
    it("renders each slot's cards after the turns that raised them, in slot order", () => {
      const states = {
        [NOTES.id]: [
          { id: "a", after: "user-1" },
          { id: "b", after: "user-2" },
          { id: "c", after: "user-2" },
        ],
      };

      const placed = placeChatCards(TRANSCRIPT, TRANSCRIPT, states, NO_CARD_ACTIONS, [NOTES_SLOT]);

      expect([...placed.keys()]).toEqual([1, 4]);
      render(<>{placed.get(4)}</>);
      expect(screen.getAllByText(/^card /).map((node) => node.textContent)).toEqual([
        "card b",
        "card c",
      ]);
    });

    it("hands each slot the whole transcript to place by, while placing cards among the visible messages", () => {
      const hidden = { ...message("user-2", "user"), isVisible: false };
      const place = jest.fn(() => [{ id: "a", afterUserMessageId: "user-1" }]);
      const slot = defineChatCardSlot({ key: NOTES, place, render: () => <div>card a</div> });
      const visible = TRANSCRIPT.slice(0, 2);

      const placed = placeChatCards(
        visible,
        [...visible, hidden],
        NO_CHAT_STATES,
        NO_CARD_ACTIONS,
        [slot]
      );

      expect(place).toHaveBeenCalledWith([], [...visible, hidden]);
      expect([...placed.keys()]).toEqual([1]);
    });

    it("places nothing for a slot whose state is still its initial one, or in an empty transcript", () => {
      const states = { [NOTES.id]: [{ id: "a", after: "user-1" }] };

      expect(
        placeChatCards(TRANSCRIPT, TRANSCRIPT, NO_CHAT_STATES, NO_CARD_ACTIONS, [NOTES_SLOT]).size
      ).toBe(0);
      expect(placeChatCards([], [], states, NO_CARD_ACTIONS, [NOTES_SLOT]).size).toBe(0);
    });

    it("hands each card an action sender that names the card's own key", () => {
      const actOnCard = jest.fn();
      const slot = defineChatCardSlot({
        key: NOTES,
        place: () => [{ id: "a", afterUserMessageId: "user-1" }],
        render: (_notes, _cardId, { act }) => (
          <button type="button" onClick={() => act("pin", { id: "a" })}>
            Pin
          </button>
        ),
      });

      render(
        <>{placeChatCards(TRANSCRIPT, TRANSCRIPT, NO_CHAT_STATES, actOnCard, [slot]).get(1)}</>
      );
      fireEvent.click(screen.getByText("Pin"));

      expect(actOnCard).toHaveBeenCalledWith("notes", "pin", { id: "a" });
    });
  });

  describe("ChatCardSlotsContext", () => {
    function PlacedCards() {
      const slots = useContext(ChatCardSlotsContext);
      return (
        <>{placeChatCards(TRANSCRIPT, TRANSCRIPT, NO_CHAT_STATES, NO_CARD_ACTIONS, slots).get(1)}</>
      );
    }

    it("hands a pane the slots its provider lists", () => {
      const slot = defineChatCardSlot({
        key: NOTES,
        place: () => [{ id: "a", afterUserMessageId: "user-1" }],
        render: () => <div>card a</div>,
      });

      render(
        <ChatCardSlotsContext.Provider value={[slot]}>
          <PlacedCards />
        </ChatCardSlotsContext.Provider>
      );

      expect(screen.getByText("card a")).toBeTruthy();
    });

    it("throws when a pane places cards with no provider, since a pane without the app's slots would silently drop every card (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
      jest.spyOn(console, "error").mockImplementation(() => {});

      expect(() => render(<PlacedCards />)).toThrow(/ChatCardSlotsContext\.Provider/);
    });
  });

  describe("defineChatCardSlot()", () => {
    it("returns the slot unchanged and frozen", () => {
      expect(NOTES_SLOT.key).toBe(NOTES);
      expect(Object.isFrozen(NOTES_SLOT)).toBe(true);
      expect(NOTES_SLOT.place([], [])).toEqual(NO_PLACED_CHAT_CARDS);
    });
  });
});
