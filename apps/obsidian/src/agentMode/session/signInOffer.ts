import { defineChatExtension } from "@/agentMode/session/chatExtension";
import { AuthRequiredError } from "@/agentMode/session/errors";
import { SIGN_IN_OFFER } from "@/agentMode/session/types";
import { USER_SENDER } from "@/constants";

export const SIGN_IN_OFFER_EXTENSION = defineChatExtension({
  key: SIGN_IN_OFFER,
  // A login the account check accepted can still be rejected mid-chat, so the failed reply offers Sign in beside it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1029
  onTurnFailed: (offer, chat, { error }) => {
    if (!(error instanceof AuthRequiredError)) return offer;
    const userMessages = chat
      .getDisplayMessages()
      .filter((message) => message.sender === USER_SENDER);
    return {
      backendId: chat.backendId,
      afterUserMessageId: userMessages[userMessages.length - 1]?.id ?? null,
      signInStarted: false,
    };
  },
});
