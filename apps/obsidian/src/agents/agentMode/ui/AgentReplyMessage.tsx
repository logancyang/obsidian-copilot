import type { LiveChatMessage, TurnFileChange } from "@/agentMode/session/types";
import { FilesChangedCard } from "@/agentMode/ui/FilesChangedCard";
import { defineMessageRowKind, type MessageRowKind } from "@/agentMode/ui/messageRowKinds";
import type { AgentMention } from "@/agents/agentMentions";
import { readAgentReply, type AgentReply, type AgentReplyMarker } from "@/agents/agentReply";
import { AgentMessageCard } from "@/agents/agentMode/ui/AgentMessageCard";
import { AskedAgentRequester } from "@/agents/agentMode/ui/AskedAgentRequester";
import { useChatAgents } from "@/agents/ui/chatAgents";
import { USER_SENDER } from "@/constants";
import React from "react";

export interface RelayRun {
  relay: AgentReply;
  run: AgentMention | undefined;
}

const parsed = new WeakMap<LiveChatMessage, AgentReply | null>();
const lastRuns = new WeakMap<AgentReply, RelayRun>();

function relayOf(message: LiveChatMessage): AgentReply | null {
  if (message.sender !== USER_SENDER) return null;
  if (!parsed.has(message)) parsed.set(message, readAgentReply(message.message));
  return parsed.get(message) ?? null;
}

// A relayed reply is read from the plugin's marker on the message, never from an agent's own reply, and drawn from the run saved on the message that asked.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/947
export function relayRuns(messages: readonly LiveChatMessage[]): ReadonlyMap<string, RelayRun> {
  const runs = new Map<string, AgentMention>();
  for (const message of messages) {
    for (const mention of message.agentMentions ?? []) runs.set(mention.id, mention);
  }
  const relays = new Map<string, RelayRun>();
  for (const message of messages) {
    const relay = relayOf(message);
    if (!relay) continue;
    const run = runs.get(relay.marker.mention);
    // A relay whose run is unchanged keeps its entry, so its memoised row skips the live turn's renders. https://github.com/logancyang/obsidian-copilot/issues/3343
    const last = lastRuns.get(relay);
    const entry = last && last.run === run ? last : { relay, run };
    lastRuns.set(relay, entry);
    relays.set(message.id, entry);
  }
  return relays;
}

export interface AgentReplyMessageProps {
  marker: AgentReplyMarker;
  reply: string;
  run?: AgentMention;
  fileChanges?: TurnFileChange[];
  onOpenFileChange?: (change: TurnFileChange) => void;
  children?: React.ReactNode;
}

const ENDED_WITHOUT_WORDS: Partial<Record<AgentMention["status"], string>> = {
  stopped: "stopped",
  didnt_finish: "didn't finish",
};

// A relay reads as a message from the asked agent, its question or its reply alike, on the same card as the ask; only a run that ended with nothing to say says how it ended. The files it changed stay below, since Revoke lives there.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/967
export const AgentReplyMessage: React.FC<AgentReplyMessageProps> = ({
  marker,
  reply,
  run,
  fileChanges,
  onOpenFileChange,
  children,
}) => {
  const agent = useChatAgents().find(({ slug }) => slug === marker.agent);
  const ended = reply || !run ? undefined : ENDED_WITHOUT_WORDS[run.status];
  return (
    <div className="tw-flex tw-flex-col tw-gap-1 tw-px-3 tw-pt-2">
      <AgentMessageCard
        before={ended ? undefined : "Message from"}
        name={marker.name}
        faceSrc={agent?.faceSrc}
        after={ended}
        run={{ runId: marker.mention }}
      />
      {children}
      {fileChanges && fileChanges.length > 0 ? (
        <FilesChangedCard changes={fileChanges} onOpen={onOpenFileChange} />
      ) : null}
    </div>
  );
};

export function askedTeammateRowKind(
  savedRules: (message: LiveChatMessage) => React.ReactNode
): MessageRowKind<unknown> {
  return defineMessageRowKind<RelayRun>({
    id: "asked-teammate",
    claim: relayRuns,
    render: (message, { relay, run }, row) => ({
      body: (
        <AgentReplyMessage
          marker={relay.marker}
          reply={relay.reply}
          run={run}
          fileChanges={message.fileChanges}
          onOpenFileChange={row.openFileChange}
        >
          {savedRules(message)}
        </AgentReplyMessage>
      ),
    }),
    typedByUser: false,
    // An @-mentioned agent's card shows that agent's face and name where a subagent's shows its task.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/946
    requester: (requester) =>
      typeof requester === "object" && "agent" in requester ? (
        <AskedAgentRequester agent={requester.agent} />
      ) : undefined,
  });
}
