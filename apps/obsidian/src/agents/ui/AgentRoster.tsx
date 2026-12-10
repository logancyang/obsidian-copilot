import { agentTitle } from "@/agents/agentTitle";
import type { CustomAgent } from "@/agents/CustomAgentStore";
import {
  AgentFace,
  FACE_BADGE_CLASS,
  LOCKED_FACE_CLASS,
  LockBadge,
  ROSTER_SELECTED_FACE_CLASS,
} from "@/agents/ui/AgentFace";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { computeVisibleTabIndices } from "@/components/ui/tabOverflow";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  ChevronRight,
  Lock,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Settings,
  UserCheck,
} from "lucide-react";
import React, { useId, useLayoutEffect, useRef, useState } from "react";

export type RosterAgent = Pick<
  CustomAgent,
  "slug" | "name" | "title" | "instruction" | "faceSrc" | "pinnedAt"
>;

export interface AgentRosterProps {
  agents: readonly RosterAgent[];
  selectedSlug: string | null;
  onSelect: (slug: string | null) => void;
  emptyHero: React.ReactNode;
  newAgent?: NewAgentButtonProps;
  onOpenProfile?: (slug: string) => void;
  onTogglePin: (agent: RosterAgent) => void;
  locked?: LockedRoster;
  needsSetup?: Pick<ReadonlySet<string>, "has">;
  compact?: boolean;
  layout?: AgentRosterLayout;
  defaultTeammate?: DefaultTeammateControl;
}

export type AgentRosterLayout = "hero" | "row";

export interface DefaultTeammateControl {
  slug: string | null;
  onSet: (slug: string) => void;
}

export interface LockedRoster {
  onOpen: (slug: string) => void;
  note: React.ReactNode;
}

// A cell is wide enough for a four-character Chinese name, and the fit calculation must count the widths the classes draw.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/588
const CELL_PX = 50;
const CELL_WIDTH_CLASS = "tw-w-[50px]";
const GAP_PX = 6;
const DIVIDER_PX = 1;
const ROW_GAP_CLASS = "tw-gap-1.5";

const COPILOT_NAME = "Copilot";
const COPILOT_TITLE = "Starts fresh every chat.";
const ROSTER_QUESTION = "Who do you want to talk to?";

const CIRCLE_CLASS =
  "tw-flex tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-border tw-bg-primary";
const ROW_CIRCLE_CLASS = cn(CIRCLE_CLASS, "tw-size-[42px]");
// In a window up to 640px tall the picked face shrinks so the row and the chat input stay in view, even on a project home.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/588
const SHORT_WINDOW_PICKED_FACE_CLASS = "[@media(max-height:640px)]:tw-size-16";

export function AgentRoster({
  agents,
  selectedSlug,
  onSelect,
  emptyHero,
  newAgent,
  onOpenProfile,
  onTogglePin,
  locked,
  needsSetup,
  compact,
  layout = "hero",
  defaultTeammate,
}: AgentRosterProps): React.ReactElement {
  const labelId = useId();
  if (agents.length === 0 && !newAgent) return <>{emptyHero}</>;
  // Locked agents can't be picked for a chat, so Copilot stays selected and a face opens its locked profile.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/950
  const selected = locked ? null : (agents.find((agent) => agent.slug === selectedSlug) ?? null);
  const select = (slug: string | null) => {
    if (slug !== (selected?.slug ?? null)) onSelect(slug);
  };
  // An agent whose model can't run on this device is locked too, and its face opens its profile to fix that.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/962
  const lockOf = (slug: string): AgentLock | undefined =>
    locked ? "license" : needsSetup?.has(slug) ? "setup" : undefined;
  const choose = (slug: string) => {
    const lock = lockOf(slug);
    if (lock === "license") locked?.onOpen(slug);
    else if (lock === "setup") onOpenProfile?.(slug);
    else select(slug);
  };
  // A short pane gets one "Talking to" dropdown in place of the large face and the row, so the chat input keeps its room.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1078
  if (compact) {
    return (
      <CompactAgentPicker
        agents={agents}
        selected={selected}
        lockOf={lockOf}
        onSelect={select}
        onChoose={choose}
        newAgent={newAgent}
      />
    );
  }
  const row = (
    <FaceRow
      agents={agents}
      selected={selected}
      onSelect={select}
      onChoose={choose}
      lockOf={lockOf}
      onTogglePin={onTogglePin}
      onOpenProfile={onOpenProfile}
      newAgent={newAgent}
      labelledBy={labelId}
      layout={layout}
      defaultTeammate={defaultTeammate}
      // The row layout shows Copilot only while no teammate is picked: with no teammates, or none that can chat.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
      withCopilot={layout === "hero" || !selected}
    />
  );

  // With no agents yet, the home keeps its hero and offers "+" next to Copilot.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/939
  if (agents.length === 0) {
    return (
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-items-center">
        <div className="tw-min-w-0 tw-max-w-full">{emptyHero}</div>
        {row}
        <span id={labelId} hidden>
          {ROSTER_QUESTION}
        </span>
      </div>
    );
  }

  // The Copilot home says who is picked by the row alone, with the picked teammate's title under it, and has no line for a lock.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  if (layout === "row") {
    return (
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-items-center">
        {row}
        <span id={labelId} hidden>
          {ROSTER_QUESTION}
        </span>
        {selected && onOpenProfile && (
          <PickedTitle agent={selected} onOpen={() => onOpenProfile(selected.slug)} />
        )}
      </div>
    );
  }

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-items-center">
      <PickedAgent agent={selected} onOpenProfile={onOpenProfile} />
      {row}
      {/* The picked agent above already says who the chat is with, so only screen readers get the question, through a
      hidden label: an aria-label would make Obsidian show it as the whole row's tooltip.
      https://github.com/Brevilabs/obsidian-copilot-private/issues/978 */}
      <span id={labelId} hidden>
        {ROSTER_QUESTION}
      </span>
      {locked && (
        <div className="tw-mt-2 tw-max-w-80 tw-text-balance tw-text-center tw-text-ui-small tw-text-muted">
          {locked.note}
        </div>
      )}
    </div>
  );
}

interface PickedAgentProps {
  agent: RosterAgent | null;
  onOpenProfile?: (slug: string) => void;
}

function PickedAgent({ agent, onOpenProfile }: PickedAgentProps) {
  const title = agent ? agentTitle(agent) : COPILOT_TITLE;
  return (
    <div className="tw-flex tw-w-full tw-min-w-0 tw-flex-col tw-items-center tw-text-center">
      {agent && onOpenProfile ? (
        <ProfileFaceButton agent={agent} onOpen={() => onOpenProfile(agent.slug)} />
      ) : agent ? (
        <AgentFace src={agent.faceSrc} size="xxl" className={SHORT_WINDOW_PICKED_FACE_CLASS} />
      ) : (
        <span
          className={cn(
            CIRCLE_CLASS,
            "tw-size-[88px] tw-text-normal",
            SHORT_WINDOW_PICKED_FACE_CLASS
          )}
        >
          <CopilotBrandIcon className="tw-size-11 [@media(max-height:640px)]:tw-size-8" />
        </span>
      )}
      {/* The pressed face in the row already names the picked agent, so a screen reader hears it once.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/588 */}
      <div
        aria-hidden="true"
        className="tw-mt-2 tw-max-w-full tw-truncate tw-text-xl tw-font-semibold tw-text-normal"
      >
        {agent?.name ?? COPILOT_NAME}
      </div>
      <div className="tw-line-clamp-2 tw-min-w-0 tw-max-w-full tw-text-ui-small tw-text-muted">
        {title}
      </div>
    </div>
  );
}

interface PickedTitleProps {
  agent: RosterAgent;
  onOpen: () => void;
}

function PickedTitle({ agent, onOpen }: PickedTitleProps) {
  const title = agentTitle(agent);
  if (!title) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="clickable-icon tw-mt-1 tw-flex tw-h-6 tw-max-w-full tw-items-center tw-gap-1 tw-rounded-md tw-px-1.5 tw-py-0 tw-text-ui-small tw-text-muted tw-opacity-100 hover:tw-text-normal"
    >
      <span className="tw-min-w-0 tw-truncate" title={title}>
        {title}
      </span>
      <ChevronRight className="tw-size-3 tw-shrink-0" />
    </button>
  );
}

interface ProfileFaceButtonProps {
  agent: RosterAgent;
  onOpen: () => void;
}

const GEAR_BRIGHTER_ON_HOVER_OR_FOCUS =
  "[:hover>&]:tw-text-normal [:focus-visible>&]:tw-text-normal";

// Obsidian draws buttons as squircles, so the round face asks for a round focus ring.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/588
const ROUND_CORNERS = "[corner-shape:round]";

function ProfileFaceButton({ agent, onOpen }: ProfileFaceButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Open ${agent.name}'s profile`}
          onClick={onOpen}
          className={cn(
            "clickable-icon tw-relative tw-h-auto tw-cursor-pointer tw-rounded-full tw-bg-transparent tw-p-0 tw-shadow-none hover:tw-bg-transparent motion-safe:tw-transition-transform motion-safe:tw-duration-150 motion-safe:tw-ease-out motion-safe:hover:tw-scale-105",
            ROUND_CORNERS
          )}
        >
          <AgentFace src={agent.faceSrc} size="xxl" className={SHORT_WINDOW_PICKED_FACE_CLASS} />
          <span className={cn(FACE_BADGE_CLASS, "tw-size-6", GEAR_BRIGHTER_ON_HOVER_OR_FOCUS)}>
            <Settings className="tw-size-3.5" />
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">Open profile</TooltipContent>
    </Tooltip>
  );
}

type AgentLock = "license" | "setup";

const LOCK_LABEL: Record<AgentLock, string> = {
  license: "Supporter preview",
  setup: "Needs setup",
};

interface FaceRowProps {
  agents: readonly RosterAgent[];
  selected: RosterAgent | null;
  onSelect: (slug: string | null) => void;
  onChoose: (slug: string) => void;
  lockOf: (slug: string) => AgentLock | undefined;
  onTogglePin: (agent: RosterAgent) => void;
  onOpenProfile?: (slug: string) => void;
  newAgent?: NewAgentButtonProps;
  labelledBy: string;
  layout: AgentRosterLayout;
  withCopilot: boolean;
  defaultTeammate: DefaultTeammateControl | undefined;
}

function FaceRow({
  agents,
  selected,
  onSelect,
  onChoose,
  lockOf,
  onTogglePin,
  onOpenProfile,
  newAgent,
  labelledBy,
  layout,
  withCopilot,
  defaultTeammate,
}: FaceRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => setWidth(row.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  // Copilot and the new-agent button never move into the menu, and the selected agent always stays in the row.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/588
  const fixedCells = (withCopilot ? 1 : 0) + (newAgent ? 1 : 0);
  // Copilot counts as pinned, so a divider sits before the first unpinned agent, or before More once they all move there.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1041
  // Without Copilot in the row, a divider shows only when a pinned teammate sits before it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  const pinnedLead = withCopilot || agents.some((agent) => agent.pinnedAt !== null);
  const hasUnpinned = pinnedLead && agents.some((agent) => agent.pinnedAt === null);
  const visibleIndices = computeVisibleTabIndices({
    widths: agents.map(() => CELL_PX),
    selectedIndex: selected ? agents.indexOf(selected) : -1,
    available: width - fixedCells * (CELL_PX + GAP_PX) - (hasUnpinned ? DIVIDER_PX + GAP_PX : 0),
    gap: GAP_PX,
    overflowWidth: CELL_PX,
  });
  const overflow = agents.filter((_, index) => !visibleIndices.includes(index));
  const firstUnpinned = hasUnpinned
    ? visibleIndices.find((index) => agents[index].pinnedAt === null)
    : undefined;
  const filled = layout === "row";

  return (
    <div
      ref={rowRef}
      role="group"
      aria-labelledby={labelledBy}
      className={cn(!filled && "tw-mt-3", "tw-flex tw-w-full tw-justify-center", ROW_GAP_CLASS)}
    >
      {withCopilot && (
        <RosterCell
          label={COPILOT_NAME}
          selected={!selected}
          filled={filled}
          onClick={() => onSelect(null)}
        >
          <span
            className={cn(
              ROW_CIRCLE_CLASS,
              "tw-text-normal",
              !selected && !filled && ROSTER_SELECTED_FACE_CLASS
            )}
          >
            <CopilotBrandIcon className="tw-size-6" />
          </span>
        </RosterCell>
      )}
      {visibleIndices.map((index) => (
        <React.Fragment key={agents[index].slug}>
          {index === firstUnpinned && <PinnedDivider />}
          <AgentCell
            agent={agents[index]}
            selected={agents[index] === selected}
            lock={lockOf(agents[index].slug)}
            filled={filled}
            onSelect={onChoose}
            onTogglePin={onTogglePin}
            onOpenProfile={onOpenProfile}
            defaultTeammate={defaultTeammate}
          />
        </React.Fragment>
      ))}
      {firstUnpinned === undefined && hasUnpinned && <PinnedDivider />}
      {overflow.length > 0 && (
        <MoreAgentsMenu agents={overflow} lockOf={lockOf} onSelect={onChoose} />
      )}
      {newAgent && <NewAgentButton {...newAgent} />}
    </div>
  );
}

function PinnedDivider() {
  return <Separator orientation="vertical" className="tw-mt-2.5 tw-h-[30px]" />;
}

interface RosterCellProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  selected?: boolean;
  filled?: boolean;
}

const RosterCell = React.forwardRef<HTMLButtonElement, RosterCellProps>(
  ({ label, selected, filled, children, className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-pressed={selected}
      {...props}
      className={cn(
        "clickable-icon tw-flex tw-h-auto tw-shrink-0 tw-flex-col tw-items-center tw-gap-1 tw-rounded-md tw-bg-transparent tw-px-0 tw-pb-0.5 tw-pt-1 tw-opacity-100 tw-shadow-none",
        CELL_WIDTH_CLASS,
        selected && filled && "tw-bg-modifier-hover",
        className
      )}
    >
      {children}
      <span
        className={cn(
          "tw-max-w-full tw-truncate tw-text-ui-smaller",
          selected ? "tw-font-semibold tw-text-normal" : "tw-text-muted"
        )}
      >
        {label}
      </span>
    </button>
  )
);
RosterCell.displayName = "RosterCell";

// The Copilot home's face menu follows its board: 170px wide with the theme's menu shadow, 32px rows in muted 13px text, 15px icons centered in 20px.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
const ROW_FACE_MENU_CLASS = "tw-w-[170px] tw-shadow-[shadow:var(--shadow-s)]";
const ROW_FACE_MENU_ITEM_CLASS =
  "tw-h-8 tw-rounded-[6px] tw-py-0 tw-text-ui-small tw-text-muted [&>svg]:tw-mx-[2.5px] [&>svg]:tw-size-[15px]";

interface AgentCellProps {
  agent: RosterAgent;
  selected: boolean;
  lock: AgentLock | undefined;
  filled: boolean;
  onSelect: (slug: string) => void;
  onTogglePin: (agent: RosterAgent) => void;
  onOpenProfile?: (slug: string) => void;
  defaultTeammate: DefaultTeammateControl | undefined;
}

function AgentCell({
  agent,
  selected,
  lock,
  filled,
  onSelect,
  onTogglePin,
  onOpenProfile,
  defaultTeammate,
}: AgentCellProps) {
  const title = agentTitle(agent);
  const [menuOpen, setMenuOpen] = useState(false);
  const itemClass = cn(filled && ROW_FACE_MENU_ITEM_CLASS);
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
      <Tooltip open={menuOpen ? false : undefined}>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <RosterCell
              label={agent.name}
              aria-label={lock ? `${agent.name} · ${LOCK_LABEL[lock]}` : undefined}
              selected={lock ? undefined : selected}
              filled={filled}
              onClick={() => onSelect(agent.slug)}
              // A click or Enter picks the face; only a right-click opens its Pin and Edit profile menu.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1041
              onPointerDown={(event) => {
                if (event.button !== 2) event.preventDefault();
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onSelect(agent.slug);
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                // A license-locked teammate's files can't change, so it has nothing to pin.
                // https://github.com/Brevilabs/obsidian-copilot-private/issues/950
                if (lock !== "license") setMenuOpen(true);
              }}
            >
              <AgentFace
                src={agent.faceSrc}
                size="roster"
                selected={selected && !filled}
                locked={!!lock}
              />
            </RosterCell>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="tw-max-w-64 tw-text-center">
          <div className="tw-font-semibold">{agent.name}</div>
          {title && <div className="tw-text-muted">{title}</div>}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="center" className={cn(filled && ROW_FACE_MENU_CLASS)}>
        <DropdownMenuItem onSelect={() => onTogglePin(agent)} className={itemClass}>
          {agent.pinnedAt === null ? <Pin /> : <PinOff />}
          {agent.pinnedAt === null ? "Pin" : "Unpin"}
        </DropdownMenuItem>
        {defaultTeammate && defaultTeammate.slug !== agent.slug && (
          <DropdownMenuItem
            onSelect={() => defaultTeammate.onSet(agent.slug)}
            className={itemClass}
          >
            <UserCheck />
            Set as default
          </DropdownMenuItem>
        )}
        {onOpenProfile && (
          <DropdownMenuItem onSelect={() => onOpenProfile(agent.slug)} className={itemClass}>
            <Pencil />
            Edit profile
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface MoreAgentsMenuProps {
  agents: readonly RosterAgent[];
  lockOf: (slug: string) => AgentLock | undefined;
  onSelect: (slug: string) => void;
}

function MoreAgentsMenu({ agents, lockOf, onSelect }: MoreAgentsMenuProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <RosterCell label="More" aria-label={`Show ${agents.length} more teammates`}>
          <span className={cn(ROW_CIRCLE_CLASS, "tw-text-ui-small tw-font-semibold tw-text-muted")}>
            +{agents.length}
          </span>
        </RosterCell>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className={AGENT_MENU_CLASS}>
        {agents.map((agent) => (
          <AgentMenuItem
            key={agent.slug}
            agent={agent}
            locked={!!lockOf(agent.slug)}
            onSelect={onSelect}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const AGENT_MENU_CLASS = "tw-max-h-72 tw-w-56 tw-overflow-y-auto";

interface AgentMenuItemProps {
  agent: RosterAgent;
  locked: boolean;
  selected?: boolean;
  onSelect: (slug: string) => void;
}

function AgentMenuItem({ agent, locked, selected, onSelect }: AgentMenuItemProps) {
  return (
    <MenuRow
      icon={<AgentFace src={agent.faceSrc} size="s" className={cn(locked && LOCKED_FACE_CLASS)} />}
      name={agent.name}
      title={agentTitle(agent)}
      selected={selected}
      onSelect={() => onSelect(agent.slug)}
    >
      {agent.pinnedAt !== null && (
        <>
          <Pin className="tw-size-3 tw-shrink-0 tw-text-faint" />
          <span className="tw-sr-only">Pinned</span>
        </>
      )}
      {locked && (
        <>
          <Lock className="tw-size-3.5 tw-shrink-0 tw-text-muted" />
          <span className="tw-sr-only">Locked</span>
        </>
      )}
    </MenuRow>
  );
}

interface MenuRowProps {
  icon: React.ReactNode;
  name: string;
  title?: string;
  selected?: boolean;
  onSelect: () => void;
  children?: React.ReactNode;
}

// The current pick is told by color alone, so marking it moves nothing in the row.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1078
function MenuRow({ icon, name, title, selected, onSelect, children }: MenuRowProps) {
  return (
    <DropdownMenuItem onSelect={onSelect} aria-current={selected || undefined} className="tw-gap-2">
      {icon}
      <span
        className={cn(
          "tw-min-w-0 tw-truncate",
          title && "tw-max-w-[45%] tw-shrink-0",
          selected ? "tw-font-semibold tw-text-accent" : "tw-text-normal"
        )}
      >
        {name}
      </span>
      {title && (
        <span className="tw-ml-auto tw-min-w-0 tw-max-w-[55%] tw-truncate tw-text-ui-smaller tw-text-muted">
          {title}
        </span>
      )}
      {children}
    </DropdownMenuItem>
  );
}

interface CompactAgentPickerProps {
  agents: readonly RosterAgent[];
  selected: RosterAgent | null;
  lockOf: (slug: string) => AgentLock | undefined;
  onSelect: (slug: string | null) => void;
  onChoose: (slug: string) => void;
  newAgent?: NewAgentButtonProps;
}

function CompactAgentPicker({
  agents,
  selected,
  lockOf,
  onSelect,
  onChoose,
  newAgent,
}: CompactAgentPickerProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="clickable-icon tw-flex tw-h-auto tw-max-w-full tw-items-center tw-gap-1 tw-rounded-md tw-bg-transparent tw-px-1 tw-py-0.5 tw-text-ui-smaller tw-shadow-none"
        >
          <span className="tw-shrink-0 tw-text-muted">Talking to</span>
          {selected ? (
            <AgentFace src={selected.faceSrc} size="xs" />
          ) : (
            <CopilotBrandIcon className="tw-size-3.5 tw-shrink-0 tw-text-normal" />
          )}
          <span className="tw-min-w-0 tw-truncate tw-font-semibold tw-text-normal">
            {selected?.name ?? COPILOT_NAME}
          </span>
          <ChevronDown className="tw-size-3 tw-shrink-0 tw-text-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={AGENT_MENU_CLASS}>
        <MenuRow
          icon={<CopilotBrandIcon className="tw-size-5 tw-shrink-0 tw-text-normal" />}
          name={COPILOT_NAME}
          title={COPILOT_TITLE}
          selected={!selected}
          onSelect={() => onSelect(null)}
        />
        {agents.map((agent) => (
          <AgentMenuItem
            key={agent.slug}
            agent={agent}
            locked={!!lockOf(agent.slug)}
            selected={agent === selected}
            onSelect={onChoose}
          />
        ))}
        {newAgent && (
          <>
            <DropdownMenuSeparator />
            <MenuRow
              icon={<Plus className="tw-size-5 tw-shrink-0 tw-text-muted" />}
              name="New teammate"
              onSelect={newAgent.onClick}
            >
              {newAgent.locked && (
                <>
                  <Lock className="tw-size-3.5 tw-shrink-0 tw-text-muted" />
                  <span className="tw-sr-only">Locked</span>
                </>
              )}
            </MenuRow>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface NewAgentButtonProps {
  onClick: () => void;
  emphasized?: boolean;
  locked?: boolean;
}

export function NewAgentButton({
  onClick,
  emphasized,
  locked,
}: NewAgentButtonProps): React.ReactElement {
  return (
    <RosterCell
      label="New"
      aria-label={locked ? "New teammate · Supporter preview" : "New teammate"}
      onClick={onClick}
    >
      <span
        className={cn(
          ROW_CIRCLE_CLASS,
          "tw-relative tw-border-[1.5px] tw-border-dashed tw-bg-transparent",
          emphasized
            ? "tw-border-[color:var(--text-muted)] tw-text-normal"
            : "tw-border-border tw-text-muted"
        )}
      >
        <Plus className="tw-size-5" />
        {locked && <LockBadge />}
      </span>
    </RosterCell>
  );
}
