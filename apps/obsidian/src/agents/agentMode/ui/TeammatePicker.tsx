import { toggleAgentPin } from "@/agents/agentMode/ui/AgentProfile";
import { AgentFace } from "@/agents/ui/AgentFace";
import { saveDefaultTeammate, type AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  Check,
  ChevronDown,
  Lock,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  SquarePen,
  UserCheck,
} from "lucide-react";
import React, { useRef } from "react";

export interface TeammatePickerProps {
  teammates: AgentHomeTeammates;
  store: Parameters<typeof toggleAgentPin>[0] | undefined;
  openProfile: (slug: string) => void;
  openLocked?: (slug: string) => void;
  teammateTitle: (teammate: AgentHomeTeammates["agents"][number]) => string;
  focusInput: () => void;
  container: HTMLElement | null;
}

type TeammateLock = "license" | "setup";

const LOCK_LABEL: Record<TeammateLock, string> = {
  license: "Plus only",
  setup: "Needs setup",
};

// Obsidian draws buttons as squircles, so the line's buttons ask for the board's plain round corners.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
const LINE_BUTTON_CLASS =
  "clickable-icon tw-flex tw-w-auto tw-shrink-0 tw-items-center tw-py-0 tw-text-sm tw-font-normal tw-text-muted tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring data-[state=open]:tw-bg-modifier-hover data-[state=open]:tw-text-normal [&_svg]:tw-opacity-100";

const MENU_ROW_CLASS =
  "tw-rounded-[6px] tw-px-2 tw-text-ui-small tw-leading-[1.4] focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";

export function TeammatePicker({
  teammates,
  store,
  openProfile,
  openLocked,
  teammateTitle,
  focusInput,
  container,
}: TeammatePickerProps): React.ReactElement | null {
  const handled = useRef(false);
  const onMenuGone = useRef<(() => void) | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { agents, newAgent, needsSetup } = teammates;
  if (agents.length === 0) {
    if (!newAgent) return null;
    return (
      <button
        type="button"
        onClick={newAgent.onClick}
        className={cn(
          LINE_BUTTON_CLASS,
          "-tw-ml-[3px] tw-h-8 tw-gap-[7px] tw-rounded-full tw-pl-[3px] tw-pr-2"
        )}
      >
        <span className="tw-flex tw-size-6 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-dashed tw-border-[color:var(--text-faint)]">
          <Plus className="tw-size-3" />
        </span>
        Add a teammate
      </button>
    );
  }
  const selected = openLocked ? null : teammates.selected;
  const lockOf = (slug: string): TeammateLock | undefined =>
    openLocked ? "license" : needsSetup.has(slug) ? "setup" : undefined;
  const choose = (slug: string) => {
    const lock = lockOf(slug);
    handled.current = true;
    if (lock === "license") openLocked?.(slug);
    else if (lock === "setup") onMenuGone.current = () => openProfile(slug);
    else {
      if (slug !== selected?.slug) void teammates.select(slug);
      focusInput();
    }
  };
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        if (open) handled.current = false;
      }}
    >
      <DropdownMenuTrigger asChild>
        {/* A long teammate name gives way before it crowds the project button that shares the line.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1137 */}
        <button
          ref={buttonRef}
          type="button"
          className={cn(
            LINE_BUTTON_CLASS,
            "tw-h-7 tw-max-w-[45%] tw-gap-1.5 tw-rounded-[6px] tw-px-1.5"
          )}
        >
          {selected ? (
            <AgentFace src={selected.faceSrc} size="s" />
          ) : (
            <CopilotBrandIcon className="tw-size-5 tw-shrink-0 tw-text-normal" />
          )}
          <span
            className="tw-min-w-0 tw-truncate tw-font-semibold tw-text-normal"
            title={selected?.name ?? "Copilot"}
          >
            {selected?.name ?? "Copilot"}
          </span>
          <ChevronDown className="tw-size-3 tw-shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={16}
        // A pane split top and bottom leaves little room above the input, so the list stays inside Copilot Chat and scrolls.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
        collisionBoundary={container}
        collisionPadding={8}
        // A click that makes Copilot Chat the active pane moves the cursor into its input just after the menu opens, which would close the menu at once.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
        onFocusOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          if (handled.current) event.preventDefault();
          // The closing menu shrinks away from the pointer and takes focus back, then leaves it on the page, so the
          // profile or dialog opens only once the menu is gone, from the teammate button a closing dialog hands focus
          // back to. https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
          const open = onMenuGone.current;
          onMenuGone.current = null;
          if (!open) return;
          buttonRef.current?.focus();
          open();
        }}
        className="tw-max-h-[var(--radix-dropdown-menu-content-available-height)] tw-w-[292px] tw-max-w-[var(--radix-dropdown-menu-content-available-width)] tw-overflow-y-auto tw-shadow-[shadow:var(--menu-shadow)]"
      >
        {/* Plain Copilot stays in the menu beside the teammates and can be the default.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1188 */}
        <TeammateRow
          name="Copilot"
          face={<CopilotBrandIcon className="tw-size-5 tw-shrink-0 tw-text-normal" />}
          title=""
          picked={selected === null}
          lock={undefined}
          onChoose={() => {
            handled.current = true;
            if (teammates.selected) void teammates.select(null);
            focusInput();
          }}
          onSetDefault={
            teammates.defaultSlug === null ? undefined : () => saveDefaultTeammate(null)
          }
        />
        {agents.map((agent) => (
          <TeammateRow
            key={agent.slug}
            name={agent.name}
            face={<AgentFace src={agent.faceSrc} size="s" locked={!!lockOf(agent.slug)} />}
            title={teammateTitle(agent)}
            picked={agent.slug === selected?.slug}
            lock={lockOf(agent.slug)}
            onChoose={() => choose(agent.slug)}
            onSetDefault={
              agent.slug === teammates.defaultSlug
                ? undefined
                : () => saveDefaultTeammate(agent.slug)
            }
            profile={{
              pinned: agent.pinnedAt !== null,
              onTogglePin: () => {
                if (store) void toggleAgentPin(store, agent);
              },
              onEditProfile: () => {
                handled.current = true;
                onMenuGone.current = () => openProfile(agent.slug);
              },
            }}
          />
        ))}
        {newAgent && (
          <>
            <DropdownMenuSeparator className="tw-mx-1.5" />
            <DropdownMenuItem
              onSelect={() => {
                handled.current = true;
                onMenuGone.current = newAgent.onClick;
              }}
              className={cn(MENU_ROW_CLASS, "tw-h-8 tw-py-0 tw-text-muted [&>svg]:tw-size-3.5")}
            >
              <Plus />
              New teammate
              {newAgent.locked && (
                <>
                  <Lock className="tw-ml-auto" />
                  <span className="tw-sr-only">{LOCK_LABEL.license}</span>
                </>
              )}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface TeammateRowProfile {
  pinned: boolean;
  onTogglePin: () => void;
  onEditProfile: () => void;
}

interface TeammateRowProps {
  name: string;
  face: React.ReactNode;
  title: string;
  picked: boolean;
  lock: TeammateLock | undefined;
  onChoose: () => void;
  onSetDefault: (() => void) | undefined;
  profile?: TeammateRowProfile;
}

const ACTIONS_MENU_ITEM_CLASS =
  "tw-h-8 tw-rounded-[6px] tw-py-0 tw-text-ui-small tw-text-muted focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&>svg]:tw-mx-[2.5px] [&>svg]:tw-size-[15px]";

function TeammateRow({
  name,
  face,
  title,
  picked,
  lock,
  onChoose,
  onSetDefault,
  profile,
}: TeammateRowProps) {
  return (
    <div className="tw-group tw-flex tw-items-center tw-rounded-[6px] focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover">
      <DropdownMenuItem
        textValue={name}
        onSelect={onChoose}
        className={cn(
          MENU_ROW_CLASS,
          "tw-h-12 tw-min-w-0 tw-flex-1 tw-py-1.5 focus:tw-bg-transparent"
        )}
      >
        {face}
        <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-px">
          <span className="tw-flex tw-min-w-0 tw-items-center tw-gap-1.5">
            <span
              className={cn(
                "tw-min-w-0 tw-flex-1 tw-truncate tw-font-semibold",
                lock ? "tw-text-muted" : "tw-text-normal"
              )}
            >
              {name}
            </span>
            {picked && <Check data-picked className="tw-size-3.5 tw-shrink-0" />}
            {lock && (
              <>
                <Lock data-locked className="tw-size-3.5 tw-shrink-0 tw-text-muted" />
                <span className="tw-sr-only">{LOCK_LABEL[lock]}</span>
              </>
            )}
          </span>
          {title && <span className="tw-truncate tw-text-ui-smaller tw-text-muted">{title}</span>}
        </span>
      </DropdownMenuItem>
      {/* A license-locked teammate's files can't change, so it has nothing to pin or edit.
      https://github.com/Brevilabs/obsidian-copilot-private/issues/950 */}
      {lock !== "license" && (profile || onSetDefault) && (
        <DropdownMenuSub>
          {/* More actions opens on a click or a key, never as the pointer passes over it on the way down the menu.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1132 */}
          <DropdownMenuSubTrigger
            aria-label="More actions"
            onPointerMove={(event) => event.preventDefault()}
            onPointerLeave={(event) => event.preventDefault()}
            className="tw-mr-2 tw-hidden tw-size-[22px] tw-shrink-0 tw-cursor-default tw-items-center tw-justify-center tw-rounded-[5px] tw-bg-modifier-hover tw-text-normal tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring group-focus-within:tw-flex group-hover:tw-flex data-[state=open]:tw-flex"
          >
            <MoreHorizontal className="tw-size-3.5" />
          </DropdownMenuSubTrigger>
          {/* The design lays the actions over their button: 33 px past its right edge and 9 px below its top.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1132 */}
          <DropdownMenuSubContent
            sideOffset={-55}
            alignOffset={9}
            className="tw-w-[170px] tw-shadow-[shadow:var(--menu-shadow)]"
          >
            {profile && (
              <DropdownMenuItem onSelect={profile.onTogglePin} className={ACTIONS_MENU_ITEM_CLASS}>
                {profile.pinned ? <PinOff /> : <Pin />}
                {profile.pinned ? "Unpin" : "Pin"}
              </DropdownMenuItem>
            )}
            {onSetDefault && (
              <DropdownMenuItem onSelect={onSetDefault} className={ACTIONS_MENU_ITEM_CLASS}>
                <UserCheck />
                Set as default
              </DropdownMenuItem>
            )}
            {profile && (
              <DropdownMenuItem
                onSelect={profile.onEditProfile}
                className={ACTIONS_MENU_ITEM_CLASS}
              >
                <SquarePen />
                Edit profile
              </DropdownMenuItem>
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
    </div>
  );
}
