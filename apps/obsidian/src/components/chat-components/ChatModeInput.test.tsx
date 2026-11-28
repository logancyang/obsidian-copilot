import { ChainType } from "@/chainType";
import ChatModeInput from "@/components/chat-components/ChatModeInput";
import { resetSettings, setSettings } from "@/settings/model";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { act, render, screen } from "@testing-library/react";
import React from "react";

const mockPickTag = { current: () => {} };
jest.mock("@/components/chat-components/ChatInput", () => ({
  __esModule: true,
  default: jest
    .requireActual<typeof React>("react")
    .forwardRef((props: { onTagSelected?: () => void; toolControls?: React.ReactNode }, _ref) => {
      mockPickTag.current = () => props.onTagSelected?.();
      return <div>{props.toolControls}</div>;
    }),
}));
jest.mock("@/components/chat-components/ChatToolControls", () => ({
  ChatToolControls: (props: { vaultToggle: boolean }) => (
    <span>{props.vaultToggle ? "Vault search on" : "Vault search off"}</span>
  ),
}));

function renderInput(chainType: ChainType) {
  setSettings({ defaultChainType: chainType });
  const shell = createFakeUiShell();
  render(
    <UiShellContext.Provider value={shell}>
      <ChatModeInput
        {...({} as React.ComponentProps<typeof ChatModeInput>)}
        inputMessage=""
        handleSendMessage={() => {}}
      />
    </UiShellContext.Provider>
  );
  return shell;
}

describe("ChatModeInput", () => {
  beforeEach(() => {
    resetSettings();
    setSettings({ enableAutonomousAgent: false });
  });

  describe("ChatModeInput()", () => {
    it("turns on vault search and says so in a notice when a tag is picked in a Copilot Plus chat", () => {
      const shell = renderInput(ChainType.COPILOT_PLUS_CHAIN);

      act(() => mockPickTag.current());

      expect(screen.getByText("Vault search on")).toBeTruthy();
      expect(shell.notices).toEqual([{ message: "Vault search enabled for tag query" }]);
    });

    it("leaves vault search off and shows no notice when a tag is picked outside Copilot Plus", () => {
      const shell = renderInput(ChainType.LLM_CHAIN);

      act(() => mockPickTag.current());

      expect(screen.getByText("Vault search off")).toBeTruthy();
      expect(shell.notices).toEqual([]);
    });
  });
});
