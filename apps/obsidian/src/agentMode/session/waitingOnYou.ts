import type { CopilotSettings } from "@/settings/model";

// The question sits in a reply's last lines, and sending the user's request as well judged no better on 97 real turn endings.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
const REPLY_TAIL_CHARS = 1500;
// At 0.7, 91 of 97 hand-labeled turn endings were judged right and 62 of the 63 that waited on the user were caught.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
const WAITING_THRESHOLD = 0.7;

const WAITING_QUESTION = {
  type: "noul",
  instructions:
    "An AI agent just ended its turn in a chat. Does its last message wait for the user to reply before anything more happens?",
  criteria: {
    true: "It asks the user a question, asks them to choose, approve or confirm, asks whether it should do a next step, or asks them to do something such as signing in or testing",
    false: "It reports finished work or answers the question and asks the user for nothing",
  },
} as const;

export interface WaitingQuestionClient {
  broca(
    state: Record<string, unknown>,
    questions: Record<string, unknown>
  ): Promise<Record<string, { noul: number }>>;
}

export function isWaitingOnYouEnabled(
  settings: Pick<CopilotSettings, "flagChatsWaitingOnYou" | "isPaidUser">
): boolean {
  return settings.flagChatsWaitingOnYou && settings.isPaidUser === true;
}

export async function judgeWaitingOnYou(
  client: WaitingQuestionClient,
  replyText: string
): Promise<boolean> {
  const characters = Array.from(replyText.trim());
  const tail = characters.slice(-REPLY_TAIL_CHARS).join("");
  const answers = await client.broca(
    { agent_last_message: characters.length > REPLY_TAIL_CHARS ? `…${tail}` : tail },
    { waiting_on_user: WAITING_QUESTION }
  );
  const score = answers.waiting_on_user?.noul;
  if (typeof score !== "number") throw new Error("Jev answered without a score");
  return score >= WAITING_THRESHOLD;
}
