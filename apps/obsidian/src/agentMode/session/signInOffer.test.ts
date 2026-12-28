import { AgentReportedError, AuthRequiredError } from "@/agentMode/session/errors";
import { fakeChatView } from "@/agentMode/session/testing/fakeChat";
import type { AgentChatMessage } from "@/agentMode/session/types";
import { AI_SENDER, USER_SENDER } from "@/constants";
import type { SignInOffer } from "@/agentMode/session/types";
import { SIGN_IN_OFFER_EXTENSION } from "./signInOffer";

const TRANSCRIPT: readonly AgentChatMessage[] = [
  { id: "u1", sender: USER_SENDER, message: "hi", isVisible: true, timestamp: null },
  { id: "a1", sender: AI_SENDER, message: "hello", isVisible: true, timestamp: null },
  { id: "u2", sender: USER_SENDER, message: "say ok", isVisible: true, timestamp: null },
];

const ISSUE_1029 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1029";

describe("signInOffer", () => {
  describe("SIGN_IN_OFFER_EXTENSION", () => {
    describe("onTurnFailed()", () => {
      const fail = (
        current: SignInOffer | null,
        error: unknown,
        messages: readonly AgentChatMessage[] = TRANSCRIPT
      ) =>
        SIGN_IN_OFFER_EXTENSION.onTurnFailed!(current, fakeChatView(messages), {
          errorText: error instanceof Error ? error.message : String(error),
          error,
        }) as SignInOffer | null;

      it(`${ISSUE_1029} offers Sign in for the chat's agent after the message whose reply the agent refused for a rejected login`, () => {
        expect(fail(null, new AuthRequiredError("401 Unauthorized"))).toEqual({
          backendId: "claude",
          afterUserMessageId: "u2",
          signInStarted: false,
        });
      });

      it(`${ISSUE_1029} moves the offer to the latest rejected reply and clears a sign-in the user had started`, () => {
        const earlier: SignInOffer = {
          backendId: "claude",
          afterUserMessageId: "u1",
          signInStarted: true,
        };

        expect(fail(earlier, new AuthRequiredError())).toEqual({
          backendId: "claude",
          afterUserMessageId: "u2",
          signInStarted: false,
        });
      });

      it("anchors the offer to the top of the chat when no user message is shown", () => {
        expect(fail(null, new AuthRequiredError(), [])?.afterUserMessageId).toBeNull();
      });

      it("keeps the current offer when a reply fails for any reason other than a rejected login", () => {
        const current: SignInOffer = {
          backendId: "claude",
          afterUserMessageId: "u1",
          signInStarted: false,
        };

        expect(fail(null, new AgentReportedError("model overloaded"))).toBeNull();
        expect(fail(current, new Error("network down"))).toBe(current);
      });
    });
  });
});
