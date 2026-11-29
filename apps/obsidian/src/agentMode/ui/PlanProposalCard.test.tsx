import type { CurrentPlan } from "@/agentMode/session/types";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { PlanProposalCard } from "@/agentMode/ui/PlanProposalCard";
import {
  fakeSessionClient,
  type FakeSessionClient,
} from "@/agentMode/ui/testing/fakeSessionClient";
import { fakeChatDesktopViews } from "@/agentMode/ui/testing/chatDesktopViews";
import type { ChatDesktopViews } from "@/agentMode/ui/chatDesktopViews";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

function renderCard(fake: FakeSessionClient, views: ChatDesktopViews | undefined) {
  render(
    <SessionClientContext.Provider value={fake.client}>
      <PlanProposalCard plan={PLAN} liveChatId="chat-1" views={views} />
    </SessionClientContext.Provider>
  );
}

describe("PlanProposalCard", () => {
  describe("PlanProposalCard()", () => {
    it("rejects the plan by sending its chat a resolvePlan command, and keeps the decision buttons off until the host answers", async () => {
      const fake = fakeSessionClient();
      fake.answerCommands(() => null);
      renderCard(fake, fakeChatDesktopViews());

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
      renderCard(fake, fakeChatDesktopViews());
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

    it("closes the plan's preview after an approval once the host answers", async () => {
      const fake = fakeSessionClient();
      fake.answerCommands(() => null);
      const views = fakeChatDesktopViews();
      renderCard(fake, views);

      fireEvent.click(screen.getByRole("button", { name: "Approve" }));
      expect(views.closePlanPreview).not.toHaveBeenCalled();
      act(() => fake.settleCommand(0, { ok: true }));

      await waitFor(() => expect(views.closePlanPreview).toHaveBeenCalledWith("plan-1"));
    });

    it("opens the plan in a preview that reads the same chat", () => {
      const views = fakeChatDesktopViews();
      renderCard(fakeSessionClient(), views);

      fireEvent.click(screen.getByRole("button", { name: "Open" }));

      expect(views.openPlanPreview).toHaveBeenCalledWith({
        proposalId: "plan-1",
        planMarkdown: PLAN.body,
        title: PLAN.title,
        liveChatId: "chat-1",
      });
    });

    it("offers no Open where the chat has no plan preview, as on a phone, and still approves through the host (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", async () => {
      const fake = fakeSessionClient();
      renderCard(fake, undefined);

      expect(screen.queryByRole("button", { name: "Open" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Approve" }));

      expect(fake.commands.map(({ command }) => command)).toEqual([
        { name: "resolvePlan", proposalId: "plan-1", decision: "approve" },
      ]);
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Approve" })).toHaveProperty("disabled", false)
      );
    });
  });
});
