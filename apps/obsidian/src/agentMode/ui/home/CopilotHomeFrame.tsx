import { useReducedMotion } from "@/hooks/useReducedMotion";
import { cn } from "@/lib/utils";
import React from "react";

export interface CopilotHomeFrameProps {
  header: React.ReactNode;
  rootRef?: React.Ref<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

export const TOP_LINE_BUTTON =
  "tw-h-8 tw-w-7 tw-shrink-0 tw-rounded-[6px] tw-text-muted tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";

export function CopilotHomeFrame({
  header,
  rootRef,
  onKeyDown,
  children,
}: CopilotHomeFrameProps): React.ReactElement {
  return (
    <div
      ref={rootRef}
      data-copilot-home=""
      className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden"
      onKeyDown={onKeyDown}
    >
      {header}
      <div className="tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">{children}</div>
    </div>
  );
}

export function CopilotHomeGreeting({ projectName }: { projectName?: string }): React.ReactElement {
  const text = projectName ? `What's next for ${projectName}?` : "What can I do for you?";
  return (
    <div
      title={projectName && text}
      className="tw-truncate tw-px-1 tw-pb-3.5 tw-text-2xl tw-font-semibold tw-leading-[1.4] tw-text-normal"
    >
      {text}
    </div>
  );
}

const GLIDE: KeyframeAnimationOptions = { duration: 360, easing: "cubic-bezier(0.4, 0, 0.2, 1)" };
// Two greetings or lists over each other are hard to read, so the old one is gone before the new one shows.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1198
const FADE_OUT: KeyframeAnimationOptions = { duration: 120, easing: "ease-out", fill: "forwards" };
const FADE_IN: KeyframeAnimationOptions = {
  duration: 240,
  delay: 120,
  easing: "ease-out",
  fill: "backwards",
};

function copyInPlace(element: HTMLElement): HTMLElement {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.setAttribute("inert", "");
  copy.setCssStyles({
    position: "absolute",
    top: `${element.offsetTop}px`,
    left: `${element.offsetLeft}px`,
    width: `${element.offsetWidth}px`,
    height: `${element.offsetHeight}px`,
    margin: "0",
    opacity: element.win.getComputedStyle(element).opacity,
  });
  return copy;
}

interface HomeColumnProps {
  centered: boolean;
  compact: boolean;
  project: CopilotHomeLayoutProps["project"];
  reducedMotion: boolean;
  controls: React.ReactNode;
  below: React.ReactNode;
}

interface ShownColumn {
  top: number;
  leaving: HTMLElement[];
}

// Another project's chats give the centred column another height, which would move the input to its new place in one
// frame. No hook can read the column just before the page changes, so this is a class.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1198
class HomeColumn extends React.Component<HomeColumnProps> {
  private readonly columnRef = React.createRef<HTMLDivElement>();
  private readonly greetingRef = React.createRef<HTMLDivElement>();
  private readonly belowRef = React.createRef<HTMLDivElement>();
  private motion: Animation[] = [];

  private fadingParts(): HTMLElement[] {
    return [this.greetingRef.current, this.belowRef.current].filter((part) => part !== null);
  }

  getSnapshotBeforeUpdate(previous: HomeColumnProps): ShownColumn | null {
    const { centered, project, reducedMotion } = this.props;
    const column = this.columnRef.current;
    const switched = previous.centered && centered && previous.project?.id !== project?.id;
    if (!switched || reducedMotion || !column) return null;
    return {
      top: column.getBoundingClientRect().top,
      leaving: this.fadingParts().map(copyInPlace),
    };
  }

  componentDidUpdate(_props: HomeColumnProps, _state: unknown, shown: ShownColumn | null): void {
    const column = this.columnRef.current;
    if (!column) return;
    if (shown || !this.props.centered) this.motion.forEach((animation) => animation.cancel());
    // All chats and Archive take over the same column, so they would move and show the home's old chats with it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1198
    if (!this.props.centered) {
      column.querySelectorAll(":scope > [inert]").forEach((copy) => copy.remove());
    }
    if (!shown) return;
    const shift = shown.top - column.getBoundingClientRect().top;
    this.motion = [
      column.animate(
        [{ transform: `translateY(${shift}px)` }, { transform: "translateY(0)" }],
        GLIDE
      ),
      // The moving column and the old chats reach past the page, which would flash a scrollbar. Only the motion is clipped,
      // so a pane too short for the home still scrolls. https://github.com/Brevilabs/obsidian-copilot-private/issues/1202
      column.parentElement!.animate([{ overflow: "clip" }, { overflow: "clip" }], GLIDE),
      ...this.fadingParts().map((part) => part.animate([{ opacity: 0 }, { opacity: 1 }], FADE_IN)),
    ];
    for (const copy of shown.leaving) {
      column.append(copy);
      void copy.animate([{ opacity: 0 }], FADE_OUT).finished.then(() => copy.remove());
    }
  }

  render(): React.ReactNode {
    const { centered, compact, project, controls, below } = this.props;
    return (
      <div
        ref={this.columnRef}
        className={cn(
          "tw-relative tw-flex tw-min-h-0 tw-w-full tw-max-w-[680px] tw-flex-col tw-px-3",
          !centered && "tw-flex-1"
        )}
      >
        {centered && !compact && (
          <div ref={this.greetingRef} className="tw-shrink-0">
            <CopilotHomeGreeting projectName={project?.name} />
          </div>
        )}
        {controls}
        {centered && below ? (
          // The chats scroll under the input and All chats stays under them.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
          <div
            ref={this.belowRef}
            className={cn("tw-flex tw-min-h-0 tw-flex-col", !compact && "tw-mt-9")}
          >
            {below}
          </div>
        ) : (
          below
        )}
      </div>
    );
  }
}

interface CopilotHomeLayoutProps {
  rootRef?: React.Ref<HTMLDivElement>;
  compact?: boolean;
  who?: React.ReactNode;
  input: React.ReactNode;
  below: React.ReactNode;
  centered?: boolean;
  project?: { id: string; name: string };
}

// The input keeps one place in the tree whichever page shows, so a draft and its cursor survive a visit to All chats.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
export function CopilotHomeLayout({
  rootRef,
  compact = false,
  who,
  input,
  below,
  centered = false,
  project,
}: CopilotHomeLayoutProps): React.ReactElement {
  const reducedMotion = useReducedMotion();
  const room = centered && !compact && (
    <div aria-hidden="true" className="tw-min-h-4 tw-flex-1 tw-basis-0" />
  );
  // A short pane keeps the input up under the header and gives the chats every line below it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  const top = compact ? <div aria-hidden="true" className="tw-h-3.5 tw-shrink-0" /> : room;
  return (
    // The column keeps the board's 12px from the pane's edges, so it takes back the chat view's landing padding.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
    <div
      ref={rootRef}
      className="-tw-mx-2 tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-items-center"
    >
      {top}
      <HomeColumn
        centered={centered}
        compact={compact}
        project={project}
        reducedMotion={reducedMotion}
        controls={
          <>
            {who && (
              <div
                className={cn(
                  "tw-flex tw-h-10 tw-shrink-0 tw-items-center tw-justify-between tw-px-0.5",
                  compact && "tw-h-[38px]"
                )}
              >
                {who}
              </div>
            )}
            <div className="tw-shrink-0">{input}</div>
          </>
        }
        below={below}
      />
      {room}
    </div>
  );
}
