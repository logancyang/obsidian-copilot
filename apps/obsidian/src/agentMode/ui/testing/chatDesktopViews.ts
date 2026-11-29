import type { ChatDesktopViews } from "@/agentMode/ui/chatDesktopViews";

export function fakeChatDesktopViews(): jest.Mocked<ChatDesktopViews> {
  return { openTurnDiff: jest.fn(), openPlanPreview: jest.fn(), closePlanPreview: jest.fn() };
}
