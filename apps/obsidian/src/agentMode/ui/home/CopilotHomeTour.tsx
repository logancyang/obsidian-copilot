import { Button } from "@/components/ui/button";
import { Map } from "lucide-react";
import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type TourOptions =
  | { setup: true }
  | {
      setup?: false;
      historyLoaded: boolean;
      projectsLoaded: boolean;
      teammatesLoaded: boolean;
      hasTeammates: boolean;
      locked: boolean;
    };

interface Step {
  id: string;
  target: HTMLElement;
  title: string;
  text: string;
}

function visibleSteps(pane: HTMLElement, options: TourOptions): Step[] {
  const steps: Step[] = [];
  const find = (name: string) => pane.querySelector<HTMLElement>(`[data-tour="${name}"]`);
  function add(id: string, title: string, text: string, target = find(id)) {
    if (target) steps.push({ id, target, title, text });
  }

  if (options.setup) {
    add(
      "agents",
      "Choose an agent",
      "Pick an agent to answer questions and work with notes in your vault."
    );
    add(
      "setup",
      "Finish setup",
      "Follow the prompt here. When chat opens, choose Tour again to explore Copilot home."
    );
    return steps;
  }

  add(
    "composer",
    "Start a chat",
    "Ask your agent to turn notes into a plan. Type @ for notes or / for commands."
  );
  if (options.teammatesLoaded) {
    add(
      "teammate",
      options.locked
        ? "Teammates with Plus"
        : options.hasTeammates
          ? "Choose a teammate"
          : "Add a teammate",
      options.locked
        ? "Give a teammate a role and instructions for recurring work, or keep using Copilot."
        : options.hasTeammates
          ? "Each teammate brings their own instructions and memory to the chat."
          : "Give a teammate a role, like writing coach, or keep chatting with Copilot."
    );
  }
  if (options.projectsLoaded) {
    add(
      "project",
      "Keep a project together",
      "Choose a project to share notes and instructions across its chats."
    );
  }
  if (!options.historyLoaded) {
    add(
      "history",
      "Loading chats…",
      "Recent chats will appear below the message box.",
      find("composer")
    );
    return steps;
  }
  add(
    "history",
    "Needs your attention",
    "Check here for unread replies, questions and requests for approval.",
    find("attention")
  );
  const recent = find("recent");
  const all = find("all");
  add(
    "recent",
    "Recent chats",
    recent
      ? "Resume a chat here. Open All chats to find older ones."
      : all
        ? "Open All chats to find chats beyond this list."
        : "After your first chat, look below this box to pick up where you left off.",
    recent ?? all ?? find("composer")
  );
  return steps;
}

interface SpotlightProps {
  pane: HTMLElement;
  step: Step;
  children: React.ReactNode;
}

function Spotlight({ pane, step, children }: SpotlightProps) {
  const card = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<React.CSSProperties>();
  const [placement, setPlacement] = useState<React.CSSProperties>();
  useLayoutEffect(() => {
    const panel = card.current;
    if (!panel) return;
    const target = step.target;
    target.scrollIntoView?.({ block: "nearest" });
    const measure = () => {
      const frame = pane.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      const top = rect.top - frame.top - 4;
      const bottom = frame.bottom - rect.bottom - 4;
      setBox({
        left: rect.left - frame.left - 4,
        top,
        width: rect.width + 8,
        height: rect.height + 8,
      });
      const above = top > bottom;
      const offset = above ? frame.bottom - rect.top : rect.bottom - frame.top;
      setPlacement({
        [above ? "bottom" : "top"]: Math.max(
          8,
          Math.min(offset + 16, frame.height - panel.offsetHeight - 8)
        ),
      });
    };
    measure();
    const observer = new (pane.win as typeof window).ResizeObserver(measure);
    observer.observe(pane);
    observer.observe(target);
    observer.observe(panel);
    pane.addEventListener("scroll", measure, true);
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", measure, true);
    };
  }, [pane, step]);
  return (
    <div
      onMouseDown={(event) => {
        if (!card.current?.contains(event.target as Node)) event.preventDefault();
      }}
      className="tw-absolute tw-inset-0 tw-z-modal tw-flex tw-justify-center tw-overflow-hidden tw-px-2"
    >
      <div
        aria-hidden="true"
        className="tw-absolute tw-rounded-xl tw-shadow-[0_0_0_200vmax_rgba(0,0,0,0.46)] tw-ring-2 tw-ring-ring"
        style={box}
      />
      <div
        ref={card}
        className="tw-absolute tw-max-h-[calc(100%-16px)] tw-w-[min(21rem,calc(100%-16px))] tw-overflow-y-auto tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3.5 tw-text-normal tw-shadow-[shadow:var(--shadow-l)]"
        style={placement}
      >
        {children}
      </div>
    </div>
  );
}

interface TourDialogProps {
  pane: HTMLElement;
  options: TourOptions;
  close: () => void;
}

function TourDialog({ pane, options, close }: TourDialogProps) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [current, setCurrent] = useState(options.setup ? "agents" : "composer");
  const next = useRef<HTMLButtonElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const description = useId();
  useLayoutEffect(() => {
    setSteps(visibleSteps(pane, options));
  }, [pane, options]);
  const found = steps.findIndex((step) => step.id === current);
  const index = found < 0 ? steps.length - 1 : found;
  const step = steps[index];
  useLayoutEffect(() => {
    if (step?.id) setCurrent(step.id);
    next.current?.focus({ preventScroll: true });
  }, [step?.id]);
  if (!step) return null;
  const following = steps[index + 1];
  return (
    <Spotlight pane={pane} step={step}>
      <div
        role="dialog"
        aria-labelledby={heading}
        aria-describedby={description}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
          if (
            event.key === "Tab" &&
            event.target === (event.shiftKey ? skip.current : next.current)
          ) {
            event.preventDefault();
            (event.shiftKey ? next : skip).current?.focus();
          }
        }}
      >
        <div aria-live="polite" aria-atomic="true">
          <div className="tw-flex tw-items-center tw-gap-2 tw-text-ui-smaller tw-font-medium tw-text-accent">
            <Map aria-hidden className="tw-size-4" />
            Copilot tour
            <span className="tw-ml-auto tw-text-muted">
              {index + 1} of {steps.length}
            </span>
          </div>
          <h3 id={heading} className="tw-m-0 tw-mt-2 tw-text-base tw-font-semibold tw-text-normal">
            {step.title}
          </h3>
          <div id={description} className="tw-mt-1 tw-text-ui-small tw-leading-snug tw-text-normal">
            {step.text}
          </div>
        </div>
        <div className="tw-mt-3 tw-flex tw-items-center tw-gap-1">
          <Button
            ref={skip}
            variant="ghost2"
            size="fit"
            className="tw-h-7 tw-text-ui-small tw-text-muted"
            onClick={close}
          >
            Skip tour
          </Button>
          <span className="tw-flex-1" />
          {index > 0 && (
            <Button
              variant="ghost2"
              size="sm"
              className="tw-h-7 tw-px-2 tw-text-ui-small tw-text-normal"
              onClick={() => setCurrent(steps[index - 1].id)}
            >
              Back
            </Button>
          )}
          <Button
            ref={next}
            size="sm"
            className="tw-h-7 tw-text-ui-small"
            onClick={() => (following ? setCurrent(following.id) : close())}
          >
            {following ? "Next" : "Done"}
          </Button>
        </div>
      </div>
    </Spotlight>
  );
}

export function CopilotHomeTour(options: TourOptions) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [pane, setPane] = useState<HTMLElement | null>(null);
  function close() {
    setPane(null);
    trigger.current?.focus();
  }
  return (
    <>
      <Button
        ref={trigger}
        variant="ghost2"
        size="fit"
        className="tw-h-7 tw-shrink-0 tw-rounded-md tw-px-1.5 tw-text-ui-small tw-text-accent hover:tw-bg-modifier-hover"
        onClick={(event) =>
          setPane(
            event.currentTarget.closest<HTMLElement>("[data-copilot-home], [data-agent-setup]")
          )
        }
      >
        <Map className="tw-size-3.5" aria-hidden />
        Tour
      </Button>
      {pane && createPortal(<TourDialog pane={pane} options={options} close={close} />, pane)}
    </>
  );
}
