import type { CurrentPlan } from "@/agentMode/session/types";
import { PlanPreviewView, type PlanPreviewViewState } from "@/agentMode/ui/PlanPreviewView";
import {
  fakeSessionClient,
  type FakeSessionClient,
} from "@/agentMode/ui/testing/fakeSessionClient";
import { act, fireEvent, waitFor, within } from "@testing-library/react";
import type { App, WorkspaceLeaf } from "obsidian";

jest.mock("@/logger");
jest.mock("@/utils/renderMarkdown", () => ({
  renderMarkdown: jest.fn((_app, markdown: string, el: HTMLElement) => {
    el.textContent = markdown;
    return Promise.resolve();
  }),
}));

HTMLElement.prototype.empty = function (this: HTMLElement): void {
  this.replaceChildren();
};

const PLAN: CurrentPlan = {
  id: "plan-1",
  revision: 1,
  body: "# Outline\n\n- Goals",
  title: "Write the outline",
  permissionGated: true,
  pendingToolCallId: "plan-call",
  decision: "pending",
};

const STATE: PlanPreviewViewState = {
  proposalId: "plan-1",
  planMarkdown: PLAN.body,
  title: PLAN.title,
  liveChatId: "chat-1",
};

const openViews: PlanPreviewView[] = [];

function previewApp(detach = jest.fn()): App {
  const app = {
    workspace: {
      getActiveFile: () => null,
      getLeavesOfType: () => [{ view: openViews[0], detach }],
    },
  };
  return app as unknown as App;
}

async function openPreview(fake: FakeSessionClient, app = previewApp()): Promise<PlanPreviewView> {
  const view = new PlanPreviewView({ app } as unknown as WorkspaceLeaf, fake.client);
  openViews.push(view);
  await act(async () => {
    await view.onOpen();
    await view.setState(STATE);
  });
  return view;
}

describe("PlanPreviewView", () => {
  describe("PlanPreviewView", () => {
    afterEach(async () => {
      await act(async () => {
        for (const view of openViews.splice(0)) await view.onClose();
      });
    });

    describe("setState()", () => {
      it("shows the chat's current plan from the client with Reject and Approve, and follows the plan as the agent revises it", async () => {
        const fake = fakeSessionClient({ "chat-1": { currentPlan: PLAN } });
        const view = await openPreview(fake);
        const preview = within(view.containerEl);

        expect(preview.getByText("Write the outline")).toBeTruthy();
        expect(preview.getByRole("button", { name: "Approve" })).toBeTruthy();
        act(() =>
          fake.setState("chat-1", {
            currentPlan: { ...PLAN, revision: 2, body: "# Outline\n\n- Risks" },
          })
        );

        await waitFor(() => expect(view.containerEl.textContent).toContain("- Risks"));
        expect(fake.watchedLiveChats()).toEqual(["chat-1"]);
      });

      it("rejects the plan by sending its chat a resolvePlan command, and stops offering a decision", async () => {
        const fake = fakeSessionClient({ "chat-1": { currentPlan: PLAN } });
        const view = await openPreview(fake);

        fireEvent.click(within(view.containerEl).getByRole("button", { name: "Reject" }));

        expect(fake.commands).toEqual([
          {
            liveChatId: "chat-1",
            command: { name: "resolvePlan", proposalId: "plan-1", decision: "reject" },
          },
        ]);
        expect(within(view.containerEl).queryByRole("button", { name: "Approve" })).toBeNull();
      });

      it("closes its own tab after an approval once the host answers the command", async () => {
        const fake = fakeSessionClient({ "chat-1": { currentPlan: PLAN } });
        fake.answerCommands(() => null);
        const detach = jest.fn();
        const view = await openPreview(fake, previewApp(detach));

        fireEvent.click(within(view.containerEl).getByRole("button", { name: "Approve" }));
        expect(detach).not.toHaveBeenCalled();
        act(() => fake.settleCommand(0, { ok: true }));

        await waitFor(() => expect(detach).toHaveBeenCalledTimes(1));
      });

      it("offers Reject and Approve again and keeps its tab open when the host refuses the decision (https://github.com/Brevilabs/obsidian-copilot-private/issues/611)", async () => {
        const fake = fakeSessionClient({ "chat-1": { currentPlan: PLAN } });
        fake.answerCommands(() => null);
        const detach = jest.fn();
        const view = await openPreview(fake, previewApp(detach));

        fireEvent.click(within(view.containerEl).getByRole("button", { name: "Approve" }));
        expect(within(view.containerEl).queryByRole("button", { name: "Approve" })).toBeNull();
        act(() => fake.settleCommand(0, { ok: false, code: "failed", message: "Could not run." }));

        await waitFor(() =>
          expect(within(view.containerEl).getByRole("button", { name: "Approve" })).toBeTruthy()
        );
        expect(detach).not.toHaveBeenCalled();
      });

      it("says the plan is no longer pending when its chat has no current plan", async () => {
        const view = await openPreview(fakeSessionClient({ "chat-1": {} }));

        expect(view.containerEl.textContent).toContain("Plan no longer pending.");
        expect(within(view.containerEl).queryByRole("button", { name: "Reject" })).toBeNull();
      });
    });
  });
});
