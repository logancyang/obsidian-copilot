import type { BuiltinPreferences } from "@/settings/builtinSkillPreferences";
import type { AgentBrand, BackendId } from "@/agentMode/session/types";
import React, { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, TextButton } from "@/components/ui/button";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AlertTriangle, CircleOff, Eye, MoreVertical, Power } from "lucide-react";
import { AgentIconButton } from "./AgentIconButton";
import { SkillRowLayout } from "./SkillRowLayout";

export interface BuiltinSkillRow {
  name: string;
  description: string;
  content: string;
}

export interface BuiltinSkillsTableProps {
  skills: readonly BuiltinSkillRow[];
  preferences?: BuiltinPreferences;
  unavailableReasons?: Readonly<Record<string, string>>;
  agents: readonly AgentBrand[];
  availableAgents: readonly BackendId[];
  pendingSkills: readonly string[];
  error?: string;
  onToggleSkill: (name: string, enabled: boolean) => void;
  onToggleAgent: (name: string, agent: BackendId, enabled: boolean) => void;
  onOpenPlus: () => void;
}

export function BuiltinSkillsTable({
  skills,
  preferences,
  unavailableReasons,
  agents,
  availableAgents,
  pendingSkills,
  error,
  onToggleSkill,
  onToggleAgent,
  onOpenPlus,
}: BuiltinSkillsTableProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="tw-space-y-3">
      <div
        id={headingId}
        role="heading"
        aria-level={3}
        className="tw-text-left tw-text-base tw-font-semibold"
      >
        Built-in skills
      </div>
      {error && (
        <div role="alert" className="tw-text-ui-smaller tw-text-error">
          {error}
        </div>
      )}
      <div className="tw-space-y-1.5">
        {skills.map((skill) => (
          <BuiltinSkillItem
            key={skill.name}
            skill={skill}
            preference={preferences?.[skill.name]}
            unavailableReason={unavailableReasons?.[skill.name]}
            agents={agents}
            availableAgents={availableAgents}
            pending={pendingSkills.includes(skill.name)}
            onToggleSkill={onToggleSkill}
            onToggleAgent={onToggleAgent}
          />
        ))}
        {skills.length === 0 && (
          <p className="tw-text-ui-smaller tw-text-muted">No built-in skills match your search.</p>
        )}
        {/* The Plus tools left this table for one switch each on the Plus tab; this row says where they went.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1195 */}
        <div className="tw-flex tw-items-center tw-gap-2.5 tw-rounded-md tw-border tw-border-solid tw-border-border tw-px-3.5 tw-py-2.5 tw-text-ui-small tw-text-muted">
          <CopilotBrandIcon className="tw-size-4 tw-text-accent" />
          <span className="tw-flex-1">Web search, YouTube and X moved to the Plus tab.</span>
          <TextButton className="tw-text-ui-small" onClick={onOpenPlus}>
            Open Plus
          </TextButton>
        </div>
      </div>
    </section>
  );
}

interface BuiltinSkillItemProps extends Pick<
  BuiltinSkillsTableProps,
  "agents" | "availableAgents" | "onToggleSkill" | "onToggleAgent"
> {
  skill: BuiltinSkillRow;
  preference?: BuiltinPreferences[string];
  unavailableReason?: string;
  pending: boolean;
}

const BuiltinSkillItem = React.memo(function BuiltinSkillItem({
  skill,
  preference,
  unavailableReason,
  agents,
  availableAgents,
  pending,
  onToggleSkill,
  onToggleAgent,
}: BuiltinSkillItemProps) {
  const skillEnabled = preference?.disabled !== true;
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  return (
    <div ref={containerRef}>
      <SkillRowLayout
        name={skill.name}
        description={skill.description}
        menuOpen={menuOpen}
        annotations={
          <>
            {!skillEnabled && (
              <>
                <Badge
                  variant="secondary"
                  className="tw-hidden tw-shrink-0 @[140px]/skill-title:tw-inline-flex"
                >
                  Disabled
                </Badge>
                <span className="tw-shrink-0 @[140px]/skill-title:tw-hidden">
                  <CircleOff aria-hidden="true" className="tw-size-3.5 tw-text-muted" />
                  <span className="tw-sr-only">Disabled</span>
                </span>
              </>
            )}
            {unavailableReason && (
              <span>
                <AlertTriangle className="tw-size-3.5 tw-shrink-0 tw-text-muted" />
                <span className="tw-sr-only">{unavailableReason}</span>
              </span>
            )}
          </>
        }
        controls={
          <div className="tw-flex tw-items-center tw-gap-1.5">
            {agents.map((agent) => {
              const available = availableAgents.includes(agent.id);
              const enabled =
                skillEnabled &&
                available &&
                !unavailableReason &&
                !preference?.disabledAgents?.includes(agent.id);
              return (
                <AgentIconButton
                  key={agent.id}
                  Icon={agent.Icon}
                  agentId={agent.id}
                  agentName={agent.displayName}
                  enabled={!!enabled}
                  disabled={pending || !skillEnabled || !available || !!unavailableReason}
                  title={
                    !available
                      ? `Set up ${agent.displayName} to enable`
                      : `${skill.name} for ${agent.displayName}`
                  }
                  onClick={() => onToggleAgent(skill.name, agent.id, !enabled)}
                />
              );
            })}
          </div>
        }
        actions={
          <DropdownMenu modal={false} open={menuOpen} onOpenChange={(open) => setMenuOpen(open)}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`More actions for ${skill.name}`}>
                <MoreVertical className="tw-size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" container={containerRef.current}>
              {/* Unavailable skills cannot be re-enabled through their menu. https://github.com/logancyang/obsidian-copilot/issues/4239 */}
              <DropdownMenuItem
                disabled={pending || (!!unavailableReason && !skillEnabled)}
                className="tw-gap-2.5 tw-text-ui-small"
                onSelect={() => onToggleSkill(skill.name, !skillEnabled)}
              >
                <Power className="tw-size-3.5" />
                {skillEnabled ? "Disable skill" : "Enable skill"}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="tw-gap-2.5 tw-text-ui-small"
                onSelect={() => setPreviewOpen(!previewOpen)}
              >
                <Eye className="tw-size-3.5" />
                View SKILL.md (read-only)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      {previewOpen && (
        <pre className="tw-max-h-80 tw-overflow-auto tw-whitespace-pre-wrap tw-break-all tw-rounded-md tw-bg-secondary tw-p-3 tw-text-ui-smaller">
          {skill.content}
        </pre>
      )}
    </div>
  );
});
