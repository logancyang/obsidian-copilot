import React, { useMemo } from "react";
import { agentResponseText, buildAgentTrail } from "@/agentMode/ui/agentTrail";
import type {
  AgentCancelCause,
  AgentMessagePart,
  MessageModelAttribution,
  StopReason,
  TurnFileChange,
} from "@/agentMode/session/types";
import { ActionCard } from "@/agentMode/ui/ActionCard";
import { FilesChangedCard } from "@/agentMode/ui/FilesChangedCard";
import { ActivityGroupCard } from "@/agentMode/ui/ActivityGroupCard";
import {
  foldActivityGroups,
  type ActivityGroupNode,
  type GroupedTrailNode,
} from "@/agentMode/ui/activityGroups";
import { activityLiveStep, isReasoningActive } from "@/agentMode/ui/activityLiveStep";
import { CompactionRow } from "@/agentMode/ui/CompactionRow";
import { AgentMessageActions } from "@/agentMode/ui/AgentMessageActions";
import { ModelAttributionLabel } from "@/agentMode/ui/ModelAttributionLabel";
import { SubAgentCard } from "@/agentMode/ui/SubAgentCard";
import { ReasoningBlock } from "@/agentMode/ui/ReasoningBlock";
import { AgentMarkdownText } from "@/agentMode/ui/AgentMarkdownText";
import { CHAT_FIND_TEXT } from "@/hooks/useChatFind";
import { planEntryClass, planEntryIcon } from "@/agentMode/ui/planEntryStyles";
import type { ToolSummaryContext } from "@/agentMode/ui/toolSummaries";
import { miyoResultPaths } from "@/miyo/agentMode/miyoSearchRun";
import { useThinkingClock } from "@/agentMode/ui/useThinkingClock";
import { useTrailExpansion, type TrailExpansion } from "@/agentMode/ui/useTrailExpansion";
import { AgentTurnDurationIndicator } from "@/agentMode/ui/AgentTurnDurationIndicator";
import type { MemorySaveTrail } from "@/agents/agentMode/memorySaveCards";
import { useAgentTasks, type AgentTasksContextValue } from "@/agentMode/ui/AgentTasksContext";
import { AssistantResponseFooter } from "@/components/ui/AssistantResponseFooter";
import { getVaultBase } from "@/utils/vaultPath";
import { App } from "obsidian";

interface AgentTrailProps {
  parts: AgentMessagePart[];
  isStreaming: boolean;
  turnStartedAtMs?: number;
  turnDurationMs?: number;
  timestampMs?: number;
  responseText?: string;
  modelAttribution?: MessageModelAttribution | null;
  hideFooter?: boolean;
  app: App;
  turnStopReason?: StopReason;
  agentCancelCause?: AgentCancelCause;
  errorText?: string;
  fileChanges?: TurnFileChange[];
  memorySaves?: MemorySaveTrail | null;
  onOpenFileChange?: (change: TurnFileChange) => void;
  onContinue?: () => void;
}

const noopOpenFileChange = () => {};

// A turn that ends early without an error leaves a reply that looks finished. https://github.com/Brevilabs/obsidian-copilot-private/issues/739
const EARLY_STOP_CAUSES: Partial<Record<StopReason, string>> = {
  max_tokens: "the model hit its output limit",
  max_turn_requests: "the agent hit its step limit",
  refusal: "the model's safety system stopped it",
};

// A turn the agent ended on its own leaves the chat silent, as if it froze. https://github.com/logancyang/obsidian-copilot/issues/4062
const AGENT_CANCEL_NOTICES: Record<AgentCancelCause, string> = {
  permission_declined:
    "**Stopped:** the reply ended after you declined a permission. Send a message to say what to do next.",
  unspecified: "**Stopped:** the reply ended early. Send a message to continue.",
};

function stopReasonNotice(
  stopReason: StopReason | undefined,
  agentCancelCause: AgentCancelCause | undefined
): string | undefined {
  if (agentCancelCause) return AGENT_CANCEL_NOTICES[agentCancelCause];
  const cause = stopReason && EARLY_STOP_CAUSES[stopReason];
  return (
    cause &&
    `**Stopped early:** ${cause}, so its last step may not have run. Send another message to continue.`
  );
}

export const AgentTrail: React.FC<AgentTrailProps> = ({
  parts,
  isStreaming,
  turnStartedAtMs,
  turnDurationMs,
  timestampMs,
  responseText,
  modelAttribution,
  hideFooter = false,
  app,
  turnStopReason,
  agentCancelCause,
  errorText,
  fileChanges,
  memorySaves,
  onOpenFileChange = noopOpenFileChange,
  onContinue,
}) => {
  const answer = agentResponseText(parts);
  // A failed turn's error is stored as message text, which a reply with parts never shows.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/633
  const notice =
    errorText && answer.length === 0
      ? errorText
      : stopReasonNotice(turnStopReason, agentCancelCause);
  const hasRunningDuration = isStreaming && turnStartedAtMs !== undefined;
  // A compaction row reports its own progress and is not a reply to time or copy.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/633
  const trailNodes = buildAgentTrail(parts);
  const compactionOnly =
    trailNodes.length > 0 && trailNodes.every((node) => node.type === "compaction");
  const copyText = responseText ?? answer;
  // A reply's plain footer also carries its model label, so it shows whenever either one exists.
  // https://github.com/logancyang/obsidian-copilot/issues/5049
  const plainFooter = turnDurationMs !== undefined || modelAttribution;
  const footer =
    !isStreaming && turnStopReason !== "cancelled" && copyText.length > 0 ? (
      <AgentMessageActions
        text={copyText}
        app={app}
        durationMs={turnDurationMs}
        timestampMs={timestampMs}
        modelAttribution={modelAttribution}
        onContinue={onContinue}
      />
    ) : plainFooter ? (
      <AssistantResponseFooter
        leading={
          <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
            {turnDurationMs !== undefined ? (
              <AgentTurnDurationIndicator status="complete" durationMs={turnDurationMs} inline />
            ) : null}
            <ModelAttributionLabel attribution={modelAttribution} />
          </div>
        }
      />
    ) : null;

  return (
    <div className="tw-group/response tw-flex tw-flex-col tw-gap-1">
      <LinearTrail
        parts={parts}
        isStreaming={isStreaming}
        app={app}
        memorySaves={memorySaves ?? null}
      />
      {notice ? (
        <div className="tw-text-error">
          <AgentMarkdownText text={notice} app={app} />
        </div>
      ) : null}
      {turnStopReason !== undefined && fileChanges && fileChanges.length > 0 ? (
        <FilesChangedCard changes={fileChanges} onOpen={onOpenFileChange} />
      ) : null}
      {hasRunningDuration && !compactionOnly ? (
        <AgentTurnDurationIndicator status="running" startedAtMs={turnStartedAtMs} />
      ) : null}
      {compactionOnly || hideFooter ? null : footer}
    </div>
  );
};

interface TrailContext {
  app: App;
  lastPart: AgentMessagePart | undefined;
  expansion: TrailExpansion;
  summaryCtx: ToolSummaryContext;
  miyoPaths: readonly string[];
  tasks: AgentTasksContextValue | null;
  memorySaves: MemorySaveTrail | null;
}

const LinearTrail: React.FC<{
  parts: AgentMessagePart[];
  isStreaming: boolean;
  app: App;
  memorySaves: MemorySaveTrail | null;
}> = ({ parts, isStreaming, app, memorySaves }) => {
  const expansion = useTrailExpansion();
  const tasks = useAgentTasks();
  const summaryCtx = useMemo(() => ({ vaultBase: getVaultBase(app) }), [app]);
  const ctx: TrailContext = {
    app,
    lastPart: parts.length > 0 ? parts[parts.length - 1] : undefined,
    expansion,
    summaryCtx,
    miyoPaths: miyoResultPaths(parts),
    tasks,
    memorySaves,
  };
  const nodes = foldActivityGroups(buildAgentTrail(parts), ctx);
  return (
    <div className="tw-flex tw-flex-col tw-gap-1">
      {nodes.map((node, i) =>
        renderNode(node, i, ctx, isStreaming && i === nodes.length - 1, "root")
      )}
    </div>
  );
};

function renderNode(
  node: GroupedTrailNode,
  key: string | number,
  ctx: TrailContext,
  atLiveEdge: boolean,
  trailId: string
): React.ReactNode {
  switch (node.type) {
    case "action": {
      const expansionId = actionExpansionId(trailId, node.part.id);
      return (
        <ActionCard
          key={key}
          part={node.part}
          open={ctx.expansion.isOpen(expansionId)}
          onToggle={() => ctx.expansion.toggle(expansionId)}
        />
      );
    }
    case "toolCard": {
      const expansionId = `${trailId}/card:${node.members[0].id}`;
      return (
        <React.Fragment key={key}>
          {node.kind.render(node.members, {
            app: ctx.app,
            tasks: ctx.tasks,
            memorySaves: ctx.memorySaves,
            open: ctx.expansion.isOpen(expansionId),
            onToggle: () => ctx.expansion.toggle(expansionId),
            renderCall: (part) =>
              renderNode({ type: "action", part }, part.id, ctx, false, trailId),
          })}
        </React.Fragment>
      );
    }
    case "activityGroup":
      return (
        <ActivityGroupRow
          key={key}
          group={node}
          ctx={ctx}
          atLiveEdge={atLiveEdge}
          trailId={trailId}
        />
      );
    case "subagent": {
      // A sub-agent's calls get the same tool cards as the top level, so a task it launches keeps its card.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/793
      const children = foldActivityGroups(node.children, ctx);
      const lastChild = children[children.length - 1];
      const childTrailId = `${trailId}/subagent:${node.parent.id}`;
      return (
        <SubAgentCard
          key={key}
          parent={node.parent}
          childNodes={children}
          truncated={node.truncated}
          app={ctx.app}
          renderNode={(n, k) => renderNode(n, k, ctx, atLiveEdge && n === lastChild, childTrailId)}
        />
      );
    }
    case "reasoning": {
      // Replacing an earlier singleton plan can freeze the final thought
      // without appending another raw part, so duration also ends live state.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/336
      const isActive =
        atLiveEdge && node.part === ctx.lastPart && node.part.durationMs === undefined;
      return <ReasoningBlock key={key} part={node.part} isStreaming={isActive} />;
    }
    case "text":
      return (
        <div key={key} {...CHAT_FIND_TEXT}>
          <AgentMarkdownText
            text={node.part.text}
            streaming={atLiveEdge}
            app={ctx.app}
            miyoPaths={ctx.miyoPaths}
          />
        </div>
      );
    case "plan":
      return <PlanPill key={key} entries={node.part.entries} />;
    case "compaction":
      return <CompactionRow key={key} part={node.part} />;
  }
}

interface ActivityGroupRowProps {
  group: ActivityGroupNode;
  atLiveEdge: boolean;
  ctx: TrailContext;
  trailId: string;
}

const ActivityGroupRow: React.FC<ActivityGroupRowProps> = ({ group, atLiveEdge, ctx, trailId }) => {
  const trailingMember = group.members[group.members.length - 1];
  // A hidden trailing tool is absent from the rendered group but still ends
  // the preceding reasoning span in the raw message parts.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/336
  const groupAtLiveEdge = atLiveEdge && trailingMember?.part === ctx.lastPart;
  const reasoningActive = isReasoningActive(group.members, groupAtLiveEdge);
  const activeThoughtStartedAtMs =
    reasoningActive && trailingMember?.type === "reasoning"
      ? trailingMember.part.startedAtMs
      : undefined;
  const thinkingMs = useThinkingClock(reasoningActive, activeThoughtStartedAtMs);
  const groupExpansionId = `${trailId}/group:${group.id}`;
  const memberExpansionIds = group.members.flatMap((member) =>
    member.type === "action" ? [actionExpansionId(trailId, member.part.id)] : []
  );
  const groupOpen =
    ctx.expansion.isOpen(groupExpansionId) ||
    memberExpansionIds.some((id) => ctx.expansion.isOpen(id));

  const toggleGroup = () => {
    if (!groupOpen) {
      ctx.expansion.toggle(groupExpansionId);
      return;
    }
    if (ctx.expansion.isOpen(groupExpansionId)) ctx.expansion.toggle(groupExpansionId);
    for (const id of memberExpansionIds) {
      if (ctx.expansion.isOpen(id)) ctx.expansion.toggle(id);
    }
  };

  return (
    <ActivityGroupCard
      group={group}
      thinkingMs={thinkingMs}
      open={groupOpen}
      onToggle={toggleGroup}
      renderMember={(member, i) =>
        renderNode(
          member,
          member.type === "action" ? member.part.id : `thought-${i}`,
          ctx,
          groupAtLiveEdge,
          trailId
        )
      }
      liveStep={activityLiveStep(group.members, groupAtLiveEdge, ctx.summaryCtx)}
    />
  );
};

function actionExpansionId(trailId: string, toolCallId: string): string {
  return `${trailId}/action:${toolCallId}`;
}

interface PlanPillProps {
  entries: { content: string; status: "pending" | "in_progress" | "completed" }[];
}

const PlanPill: React.FC<PlanPillProps> = ({ entries }) =>
  entries.length === 0 ? null : (
    <div className="tw-my-1 tw-rounded tw-border tw-border-border tw-bg-secondary tw-px-2 tw-py-1">
      <p className="tw-mb-1 tw-text-xs tw-text-muted">Plan</p>
      <ul className="tw-flex tw-flex-col tw-gap-0.5 tw-text-sm">
        {entries.map((e, i) => (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- plan entries are positional and may share content
          <li key={`plan-${i}`} className="tw-flex tw-items-start tw-gap-2">
            <span aria-hidden="true">{planEntryIcon(e.status)}</span>
            <span className={planEntryClass(e.status)}>{e.content}</span>
          </li>
        ))}
      </ul>
    </div>
  );
