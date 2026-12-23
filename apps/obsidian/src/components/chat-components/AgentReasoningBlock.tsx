import { AgentActivityCard } from "@/components/chat-components/AgentActivityCard";
import { formatDuration } from "@/lib/duration";
import { ReasoningStatus } from "@/LLMProviders/chainRunner/utils/AgentReasoningState";
import { Brain } from "lucide-react";
import React, { useState } from "react";

interface AgentReasoningBlockProps {
  status: ReasoningStatus;
  elapsedSeconds: number;
  steps: string[];
}

export const AgentReasoningBlock: React.FC<AgentReasoningBlockProps> = ({
  status,
  elapsedSeconds,
  steps,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [prevStatus, setPrevStatus] = useState(status);

  if (status !== prevStatus) {
    setPrevStatus(status);
    if (status === "collapsed" || status === "complete") {
      setIsExpanded(false);
    }
  }

  if (status === "idle") {
    return null;
  }

  const isActive = status === "reasoning";
  const canExpand = steps.length > 0;

  return (
    <AgentActivityCard
      icon={Brain}
      label={
        <>
          <span>
            {isActive ? (
              <>
                Reasoning
                <span className="copilot-shimmer-text" aria-hidden="true">
                  ...
                </span>
              </>
            ) : (
              "Thought for"
            )}
          </span>
          {!isActive ? (
            <span className="tw-font-normal">{formatDuration(elapsedSeconds * 1000)}</span>
          ) : null}
        </>
      }
      expandable={canExpand}
      open={isExpanded}
      onToggle={() => setIsExpanded((expanded) => !expanded)}
    >
      {/* select-text: Obsidian turns off text selection app-wide and only the
          transcript turns it back on, so the opened thought card inherited none
          and its step text could not be selected or copied.
          https://github.com/logancyang/obsidian-copilot/issues/5036 */}
      <ul className="tw-select-text tw-list-outside tw-list-disc tw-space-y-1.5 tw-pl-4 max-md:tw-space-y-1">
        {steps.map((step, i) => (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- steps are append-only with no stable id; text may repeat
          <li key={i} className="tw-text-xs tw-leading-[1.4] tw-text-muted">
            {step}
          </li>
        ))}
      </ul>
    </AgentActivityCard>
  );
};
