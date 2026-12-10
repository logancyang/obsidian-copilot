import { agentTitle } from "@/agents/agentTitle";
import type { CustomAgent } from "@/agents/CustomAgentStore";
import {
  AgentFace,
  type AgentFaceSize,
  FACE_BADGE_CLASS,
  LOCKED_FACE_CLASS,
  LockBadge,
  ROSTER_SELECTED_FACE_CLASS,
} from "@/agents/ui/AgentFace";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import {
  COMPACT_MENU_CLASS,
  COMPACT_MENU_ITEM_CLASS,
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
  SquarePen,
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
  chatsListed?: boolean;
}

export type AgentRosterLayout = "hero" | "row" | "large-row";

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
const CELL_WIDTH_CLASS = "tw-w-[50px]";

type RosterTile = "hero" | "crew" | "greeting";

interface TileSpec {
  cellPx: number;
  gapPx: number;
  dividerPx: number;
  rowGap: string;
  cell: string;
  circle: string;
  face: AgentFaceSize;
}

// Obsidian draws buttons as squircles, so the round face and the home's tiles ask for plain round corners.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/588
const ROUND_CORNERS = "[corner-shape:round]";

const HOME_BUTTON_CLASS = cn(
  "clickable-icon tw-text-muted tw-opacity-100 tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&_svg]:tw-opacity-100",
  ROUND_CORNERS
);

const HOME_CELL_CLASS = cn(
  HOME_BUTTON_CLASS,
  "tw-relative tw-flex tw-h-auto tw-shrink-0 tw-flex-col tw-items-center tw-justify-start tw-rounded-[10px] tw-px-0 tw-text-ui-smaller tw-font-normal tw-leading-[1.4]"
);

// The Copilot home's row takes its tile sizes from the design board, while today's layout keeps its own.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
const TILES: Record<RosterTile, TileSpec> = {
  hero: {
    cellPx: 50,
    gapPx: 6,
    dividerPx: 1,
    rowGap: "tw-gap-1.5",
    cell: cn(
      "clickable-icon tw-flex tw-h-auto tw-shrink-0 tw-flex-col tw-items-center tw-gap-1 tw-rounded-md tw-bg-transparent tw-px-0 tw-pb-0.5 tw-pt-1 tw-opacity-100 tw-shadow-none",
      CELL_WIDTH_CLASS
    ),
    circle: "tw-size-[42px]",
    face: "roster",
  },
  crew: {
    cellPx: 58,
    gapPx: 2,
    dividerPx: 9,
    rowGap: "tw-gap-0.5",
    cell: cn(HOME_CELL_CLASS, "tw-w-[58px] tw-gap-[5px] tw-pb-[5px] tw-pt-1.5"),
    circle: "tw-size-9",
    face: "l",
  },
  greeting: {
    cellPx: 68,
    gapPx: 2,
    dividerPx: 9,
    rowGap: "tw-gap-0.5",
    cell: cn(HOME_CELL_CLASS, "tw-w-[68px] tw-gap-[7px] tw-pb-[7px] tw-pt-2"),
    circle: "tw-size-10",
    face: "tile",
  },
};

const COPILOT_NAME = "Copilot";
const COPILOT_TITLE = "Starts fresh every chat.";
const ROSTER_QUESTION = "Who do you want to talk to?";

const CIRCLE_CLASS =
  "tw-flex tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-border tw-bg-primary";
const HOME_COPILOT_CLASS =
  "tw-flex tw-shrink-0 tw-items-center tw-justify-center tw-rounded-[10px] tw-bg-[color-mix(in_srgb,var(--text-normal)_7%,transparent)] tw-text-normal";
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
  chatsListed = false,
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
      chatsListed={chatsListed}
      // The row layout shows Copilot only while no teammate is picked: with no teammates, or none that can chat.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
      withCopilot={layout === "hero" || !selected}
    />
  );

  // With no agents yet, the home keeps its hero and offers "+" next to Copilot.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/939
  if (agents.length === 0) {
    // The Copilot home keeps 8px under the row, so the greeting and the row center where the design board puts them.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
    return (
      <div
        className={cn(
          "tw-flex tw-min-w-0 tw-flex-col tw-items-center",
          layout !== "hero" && (chatsListed ? "tw-px-1.5 tw-pb-1.5" : "tw-pb-2")
        )}
      >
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
  if (layout !== "hero") {
    return (
      <div
        className={cn(
          "tw-flex tw-min-w-0 tw-flex-col tw-items-center tw-px-1.5",
          layout === "large-row" ? "tw-gap-4 tw-pt-1.5" : "tw-pb-1.5"
        )}
      >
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
      className={cn(
        HOME_BUTTON_CLASS,
        "tw-h-6 tw-max-w-full tw-gap-1 tw-rounded-[6px] tw-px-1.5 tw-py-0 tw-text-ui-small tw-font-normal"
      )}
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
  chatsListed: boolean;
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
  chatsListed,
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

  // The larger tiles fill an empty home; once chats are listed under the row it keeps the regular ones.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const tile: RosterTile =
    layout === "hero"
      ? "hero"
      : (agents.length === 0 && !chatsListed) || layout === "large-row"
        ? "greeting"
        : "crew";
  // Copilot and the new-agent button never move into the menu, and the selected agent always stays in the row.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/588
  const { cellPx, gapPx, dividerPx } = TILES[tile];
  const fixedCells = (withCopilot ? 1 : 0) + (newAgent ? 1 : 0);
  // Copilot counts as pinned, so a divider sits before the first unpinned agent, or before More once they all move there.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1041
  // Without Copilot in the row, a divider shows only when a pinned teammate sits before it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  const pinnedLead = withCopilot || agents.some((agent) => agent.pinnedAt !== null);
  const hasUnpinned = pinnedLead && agents.some((agent) => agent.pinnedAt === null);
  const visibleIndices = computeVisibleTabIndices({
    widths: agents.map(() => cellPx),
    selectedIndex: selected ? agents.indexOf(selected) : -1,
    available: width - fixedCells * (cellPx + gapPx) - (hasUnpinned ? dividerPx + gapPx : 0),
    gap: gapPx,
    overflowWidth: cellPx,
  });
  const overflow = agents.filter((_, index) => !visibleIndices.includes(index));
  const firstUnpinned = hasUnpinned
    ? visibleIndices.find((index) => agents[index].pinnedAt === null)
    : undefined;
  return (
    <div
      ref={rowRef}
      role="group"
      aria-labelledby={labelledBy}
      className={cn(
        tile === "hero" && "tw-mt-3",
        "tw-flex tw-w-full tw-justify-center",
        TILES[tile].rowGap
      )}
    >
      {withCopilot && (
        <RosterCell
          label={COPILOT_NAME}
          selected={!selected}
          tile={tile}
          onClick={() => onSelect(null)}
        >
          <span
            className={cn(
              tile === "hero" ? CIRCLE_CLASS : HOME_COPILOT_CLASS,
              TILES[tile].circle,
              "tw-text-normal",
              !selected && tile === "hero" && ROSTER_SELECTED_FACE_CLASS
            )}
          >
            <CopilotBrandIcon className={tile === "hero" ? "tw-size-6" : "tw-size-5"} />
          </span>
        </RosterCell>
      )}
      {visibleIndices.map((index) => (
        <React.Fragment key={agents[index].slug}>
          {index === firstUnpinned && <PinnedDivider tile={tile} />}
          <AgentCell
            agent={agents[index]}
            selected={agents[index] === selected}
            lock={lockOf(agents[index].slug)}
            tile={tile}
            onSelect={onChoose}
            onTogglePin={onTogglePin}
            onOpenProfile={onOpenProfile}
            defaultTeammate={defaultTeammate}
          />
        </React.Fragment>
      ))}
      {firstUnpinned === undefined && hasUnpinned && <PinnedDivider tile={tile} />}
      {overflow.length > 0 && (
        <MoreAgentsMenu agents={overflow} lockOf={lockOf} onSelect={onChoose} tile={tile} />
      )}
      {newAgent && <NewAgentButton {...newAgent} tile={tile} />}
    </div>
  );
}

function PinnedDivider({ tile }: { tile: RosterTile }) {
  return (
    <Separator
      orientation="vertical"
      className={tile === "hero" ? "tw-mt-2.5 tw-h-[30px]" : "tw-mx-1 tw-mt-3 tw-h-6"}
    />
  );
}

interface RosterCellProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  selected?: boolean;
  tile?: RosterTile;
}

const RosterCell = React.forwardRef<HTMLButtonElement, RosterCellProps>(
  ({ label, selected, tile = "hero", children, className, "aria-label": name, ...props }, ref) => {
    const nameId = useId();
    // Obsidian shows an aria-label as a tooltip, which on the home's tiles covered the title under the row.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
    const hiddenName = tile !== "hero" && name;
    return (
      <button
        ref={ref}
        type="button"
        aria-pressed={selected}
        aria-label={hiddenName ? undefined : name}
        aria-labelledby={hiddenName ? nameId : undefined}
        {...props}
        className={cn(
          TILES[tile].cell,
          selected && tile !== "hero" && "tw-bg-modifier-hover tw-text-normal",
          className
        )}
      >
        {children}
        <span
          className={cn(
            "tw-max-w-full tw-truncate",
            tile === "hero" &&
              cn(
                "tw-text-ui-smaller",
                selected ? "tw-font-semibold tw-text-normal" : "tw-text-muted"
              )
          )}
        >
          {label}
        </span>
        {hiddenName && (
          <span id={nameId} hidden>
            {name}
          </span>
        )}
      </button>
    );
  }
);
RosterCell.displayName = "RosterCell";

// The Copilot home's face menu follows its board: 170px wide with Obsidian's menu shadow, 32px rows in muted 13px text, 15px icons centered in 20px, and the board's square pen for Edit profile.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
const ROW_FACE_MENU_CLASS = cn("tw-w-[170px]", COMPACT_MENU_CLASS);

// A click that makes Copilot Chat the active pane moves the cursor into its input just after the menu opens, which would close the menu at once.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
function keepRowMenuOpenOnFocusMove(tile: RosterTile) {
  return tile === "hero" ? undefined : (event: Event) => event.preventDefault();
}

interface AgentCellProps {
  agent: RosterAgent;
  selected: boolean;
  lock: AgentLock | undefined;
  tile: RosterTile;
  onSelect: (slug: string) => void;
  onTogglePin: (agent: RosterAgent) => void;
  onOpenProfile?: (slug: string) => void;
  defaultTeammate: DefaultTeammateControl | undefined;
}

function AgentCell({
  agent,
  selected,
  lock,
  tile,
  onSelect,
  onTogglePin,
  onOpenProfile,
  defaultTeammate,
}: AgentCellProps) {
  const title = agentTitle(agent);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const itemClass = cn(tile !== "hero" && COMPACT_MENU_ITEM_CLASS);
  const openMenu = (at: { x: number; y: number } | null = null) => {
    // A license-locked teammate's files can't change, so it has nothing to pin.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/950
    if (lock === "license") return;
    setPointer(at);
    setMenuOpen(true);
  };
  const atPointer = tile === "hero" ? null : pointer;
  const cell = (
    <DropdownMenuTrigger asChild>
      <RosterCell
        label={agent.name}
        aria-label={lock ? `${agent.name} · ${LOCK_LABEL[lock]}` : undefined}
        selected={lock ? undefined : selected}
        tile={tile}
        onClick={() => onSelect(agent.slug)}
        // A click, Enter or Space picks the face; a right-click opens its Pin and Edit profile menu.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1041
        onPointerDown={(event) => {
          if (event.button !== 2) event.preventDefault();
        }}
        onKeyDown={(event) => {
          // macOS sends no context-menu event for a key, so the face opens its menu on Shift+F10 and the context-menu key.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
          if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
            event.preventDefault();
            openMenu();
            return;
          }
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onSelect(agent.slug);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          const face = event.currentTarget.getBoundingClientRect();
          openMenu({ x: event.clientX - face.left, y: event.clientY - face.bottom });
        }}
      >
        <AgentFace
          src={agent.faceSrc}
          size={TILES[tile].face}
          selected={selected && tile === "hero"}
          locked={!!lock}
        />
      </RosterCell>
    </DropdownMenuTrigger>
  );
  return (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(open) => (open ? openMenu() : setMenuOpen(false))}
      modal={false}
    >
      {/* The home's faces show no tooltip: each face shows its name, and the picked one's title sits under the row.
      https://github.com/Brevilabs/obsidian-copilot-private/issues/1132 */}
      {tile === "hero" ? (
        <Tooltip open={menuOpen ? false : undefined}>
          <TooltipTrigger asChild>{cell}</TooltipTrigger>
          <TooltipContent side="bottom" className="tw-max-w-64 tw-text-center">
            <div className="tw-font-semibold">{agent.name}</div>
            {title && <div className="tw-text-muted">{title}</div>}
          </TooltipContent>
        </Tooltip>
      ) : (
        cell
      )}
      <DropdownMenuContent
        // On the Copilot home a right-click opens the menu at the pointer, as on its board and in Obsidian's own context menus; the keyboard opens it under the face.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1141
        align={atPointer ? "start" : "center"}
        alignOffset={atPointer?.x}
        sideOffset={atPointer?.y}
        onFocusOutside={keepRowMenuOpenOnFocusMove(tile)}
        className={cn(tile !== "hero" && ROW_FACE_MENU_CLASS)}
      >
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
            {tile === "hero" ? <Pencil /> : <SquarePen />}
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
  tile: RosterTile;
}

function MoreAgentsMenu({ agents, lockOf, onSelect, tile }: MoreAgentsMenuProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <RosterCell label="More" aria-label={`Show ${agents.length} more teammates`} tile={tile}>
          <span
            className={cn(
              CIRCLE_CLASS,
              TILES[tile].circle,
              "tw-text-ui-small tw-font-semibold tw-text-muted"
            )}
          >
            +{agents.length}
          </span>
        </RosterCell>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="center"
        onFocusOutside={keepRowMenuOpenOnFocusMove(tile)}
        className={AGENT_MENU_CLASS}
      >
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
  tile = "hero",
}: NewAgentButtonProps & { tile?: RosterTile }): React.ReactElement {
  return (
    <RosterCell
      label="New"
      aria-label={locked ? "New teammate · Supporter preview" : "New teammate"}
      onClick={onClick}
      tile={tile}
    >
      <span
        className={cn(
          CIRCLE_CLASS,
          TILES[tile].circle,
          "tw-relative tw-border-dashed tw-bg-transparent",
          tile !== "hero"
            ? "tw-border-[color:var(--text-faint)]"
            : cn(
                "tw-border-[1.5px]",
                emphasized
                  ? "tw-border-[color:var(--text-muted)] tw-text-normal"
                  : "tw-border-border tw-text-muted"
              )
        )}
      >
        <Plus className={tile === "hero" ? "tw-size-5" : "tw-size-3.5"} />
        {locked && <LockBadge />}
      </span>
    </RosterCell>
  );
}
