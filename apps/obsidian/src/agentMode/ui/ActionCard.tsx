import React from "react";
import { CircleStop, Loader2, Check, X } from "lucide-react";
import type { ToolCallPart } from "@/agentMode/ui/agentTrail";
import type { AgentToolStatus } from "@/agentMode/session/types";
import { lookupToolSummary, type ToolSummaryContext } from "@/agentMode/ui/toolSummaries";
import { renderDiff } from "@/agentMode/ui/diffRender";
import { AgentActivityCard } from "@/components/chat-components/AgentActivityCard";
import { useOpenLinkClickProps } from "@copilot/core/openLinkClickProps";
import { useUiShell } from "@copilot/core/uiShellContext";

interface ActionCardProps {
  part: ToolCallPart;
  summaryCtx: ToolSummaryContext;
  open: boolean;
  onToggle: () => void;
}

export const ActionCard: React.FC<ActionCardProps> = ({ part, summaryCtx, open, onToggle }) => {
  const shell = useUiShell();
  const openLinkClickProps = useOpenLinkClickProps();
  const summary = lookupToolSummary(part);
  const Icon = summary.icon;
  const line = summary.collapsedLine(part, summaryCtx);
  const outcome = summary.outcome(part);
  const outputs = part.output ?? [];
  const details = summary.expandedDetails?.(part) ?? null;
  const expandable = outputs.length > 0 || details !== null;
  const link = part.status === "completed" ? (summary.target?.(part, summaryCtx) ?? null) : null;

  return (
    <AgentActivityCard
      icon={Icon}
      label={
        link ? (
          <>
            <span className="tw-shrink-0">
              {line.slice(0, line.lastIndexOf(link.label)).trimEnd()}
            </span>
            <a
              href="#"
              className="tw-min-w-0 tw-truncate tw-text-normal hover:tw-text-accent hover:tw-underline"
              {...openLinkClickProps((pane) => shell.openPath(link.path, { pane }))}
            >
              {link.label}
            </a>
          </>
        ) : (
          <span className="tw-truncate">{line}</span>
        )
      }
      trailing={<StatusBadge status={part.status} />}
      expandable={expandable}
      open={open}
      onToggle={onToggle}
    >
      {details ? (
        <pre className="tw-max-h-40 tw-overflow-auto tw-whitespace-pre-wrap tw-rounded tw-bg-secondary-alt tw-p-1 tw-text-xs">
          {details}
        </pre>
      ) : null}
      {outcome ? <div className="tw-text-xs tw-text-muted">{outcome}</div> : null}
      {outputs.map((o, i) =>
        o.type === "text" ? (
          <pre
            // eslint-disable-next-line @eslint-react/no-array-index-key -- tool outputs are append-only; index is stable
            key={`text-${i}`}
            className="tw-max-h-40 tw-overflow-auto tw-whitespace-pre-wrap tw-rounded tw-bg-secondary-alt tw-p-1 tw-text-xs"
          >
            {o.text}
          </pre>
        ) : (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- tool outputs are append-only; index is stable
          <div key={`diff-${i}-${o.path}`} className="tw-rounded tw-bg-secondary-alt tw-p-1">
            <p className="tw-font-mono tw-text-xs tw-text-muted">{o.path}</p>
            <pre className="tw-max-h-40 tw-overflow-auto tw-whitespace-pre-wrap tw-text-xs">
              {renderDiff(o.oldText, o.newText)}
            </pre>
          </div>
        )
      )}
    </AgentActivityCard>
  );
};

interface StatusBadgeProps {
  status: AgentToolStatus;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  if (status === "in_progress" || status === "pending") {
    return <Loader2 className="tw-size-3 tw-shrink-0 tw-animate-spin tw-text-loading" />;
  }
  if (status === "failed") {
    return <X className="tw-size-3 tw-shrink-0 tw-text-error" />;
  }
  if (status === "cancelled") {
    return <CircleStop className="tw-size-3 tw-shrink-0 tw-text-muted" />;
  }
  return <Check className="tw-size-3 tw-shrink-0 tw-text-success" />;
};
