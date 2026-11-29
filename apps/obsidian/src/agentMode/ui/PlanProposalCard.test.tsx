import type { CurrentPlan } from "@/agentMode/session/types";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { PlanProposalCard } from "@/agentMode/ui/PlanProposalCard";
import {
  fakeSessionClient,
  type FakeSessionClient,
} from "@/agentMode/ui/testing/fakeSessionClient";
import { PLAN_PREVIEW_VIEW_TYPE } from "@/constants";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

jest.mock("@/logger");

const PLAN: CurrentPlan = {
  id: "plan-1",
  revision: 1,
  body: "# Outline\n\n- Goals",
  title: "Write the outline",
  permissionGated: true,
  pendingToolCallId: "plan-call",
  decision: "pending",
};

function planApp() {
  const previewLeaf = { view: { getProposalId: () => "plan-1" }, detach: jest.fn() };
  const newLeaf = { setViewState: jest.fn(async () => undefined) };
  const app = {
    workspace: {
      getLeavesOfType: jest.fn(() => [previewLeaf]),
      getLeaf: jest.fn(() => newLeaf),
      revealLeaf: jest.fn(),
    },
  } as unknown as App;
  return { app, previewLeaf, newLeaf };
}

function renderCard(fake: FakeSessionClient, app: App) {
  render(
    <SessionClientContext.Provider value={fake.client}>
      <PlanProposalCard plan={PLAN} app={app} liveChatId="chat-1" />
    </SessionClientContext.Provider>
  );
}

describe("PlanProposalCard", () => {
  describe("PlanProposalCard()", () => {
    it("rejects the plan by sending its chat a resolvePlan command, and keeps the decision buttons off until the host answers", async () => {
      const fake = fakeSessionClient();
      fake.answerCommands(() => null);
      renderCard(fake, planApp().app);

      fireEvent.click(screen.getByRole("button", { name: "Reject" }));

      expect(fake.commands).toEqual([
        {
          liveChatId: "chat-1",
          command: { name: "resolvePlan", proposalId: "plan-1", decision: "reject" },
        },
      ]);
      expect(screen.getByRole("button", { name: "Approve" })).toHaveProperty("disabled", true);
      act(() => fake.settleCommand(0, { ok: true }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Approve" })).toHaveProperty("disabled", false)
      );
    });

    it("sends typed feedback with a feedback decision and clears the box", async () => {
      const fake = fakeSessionClient();
      renderCard(fake, planApp().app);
      const box = screen.getByPlaceholderText("Give feedback to redirect the plan…");

      fireEvent.change(box, { target: { value: "  Shorter, please  " } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));

      expect(fake.commands.map(({ command }) => command)).toEqual([
        {
          name: "resolvePlan",
          proposalId: "plan-1",
          decision: "feedback",
          feedbackText: "Shorter, please",
        },
      ]);
      await waitFor(() => expect(box).toHaveProperty("value", ""));
    });

    it("closes the plan's preview tab after an approval once the host answers", async () => {
      const fake = fakeSessionClient();
      fake.answerCommands(() => null);
      const { app, previewLeaf } = planApp();
      renderCard(fake, app);

      fireEvent.click(screen.getByRole("button", { name: "Approve" }));
      expect(previewLeaf.detach).not.toHaveBeenCalled();
      act(() => fake.settleCommand(0, { ok: true }));

      await waitFor(() => expect(previewLeaf.detach).toHaveBeenCalledTimes(1));
    });

    it("keeps the typed feedback when the host refuses the feedback decision (https://github.com/Brevilabs/obsidian-copilot-private/issues/611)", async () => {
      const fake = fakeSessionClient();
      fake.answerCommands(() => ({ ok: false, code: "failed", message: "Could not run." }));
      renderCard(fake, planApp().app);
      const box = screen.getByPlaceholderText("Give feedback to redirect the plan…");

      fireEvent.change(box, { target: { value: "Shorter, please" } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));

      await waitFor(() => expect(box).toHaveProperty("disabled", false));
      expect(box).toHaveProperty("value", "Shorter, please");
    });

    it("leaves the plan's preview tab open when the host refuses an approval (https://github.com/Brevilabs/obsidian-copilot-private/issues/611)", async () => {
      const fake = fakeSessionClient();
      fake.answerCommands(() => ({ ok: false, code: "failed", message: "Could not run." }));
      const { app, previewLeaf } = planApp();
      renderCard(fake, app);

      fireEvent.click(screen.getByRole("button", { name: "Approve" }));

      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Approve" })).toHaveProperty("disabled", false)
      );
      expect(previewLeaf.detach).not.toHaveBeenCalled();
    });

    it("opens the plan in a preview tab that reads the same chat", async () => {
      const { app, newLeaf } = planApp();
      jest.mocked(app.workspace.getLeavesOfType).mockReturnValue([]);
      renderCard(fakeSessionClient(), app);

      fireEvent.click(screen.getByRole("button", { name: "Open" }));

      await waitFor(() =>
        expect(newLeaf.setViewState).toHaveBeenCalledWith({
          type: PLAN_PREVIEW_VIEW_TYPE,
          active: true,
          state: {
            proposalId: "plan-1",
            planMarkdown: PLAN.body,
            title: PLAN.title,
            liveChatId: "chat-1",
          },
        })
      );
    });
  });
});
