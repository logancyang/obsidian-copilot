import { useApp } from "@/context";
import { cn } from "@/lib/utils";
import { logWarn } from "@/logger";
import { renderMarkdown } from "@/utils/renderMarkdown";
import { StreamingTextFade } from "@/utils/streamingTextFade";
import { Component } from "obsidian";
import * as React from "react";

export interface MarkdownProps {
  className?: string;
  nested?: boolean;
  onRendered?: (container: HTMLElement) => void;
  runDataviewQueries?: boolean;
  sourcePath: string;
  text: string;
  streaming?: boolean;
}

// Streaming re-renders replace every element, so a link pressed mid-stream is gone when the
// button is released and the click misses it; hold the text until the frame after the release,
// which runs after that click is handled. A release in another app sends no pointerup, so losing
// window focus also ends the press. https://github.com/Brevilabs/obsidian-copilot-private/issues/1152
function useTextHeldWhilePressed(
  text: string,
  targetRef: React.RefObject<HTMLElement | null>
): string {
  const [held, setHeld] = React.useState<string | null>(null);
  const shown = held ?? text;
  const shownRef = React.useRef(shown);
  React.useEffect(() => {
    shownRef.current = shown;
  });

  React.useEffect(() => {
    const target = targetRef.current;
    if (!target) return;
    const win = target.win;
    let frame = 0;
    const release = (): void => {
      win.removeEventListener("pointerup", release, true);
      win.removeEventListener("pointercancel", release, true);
      win.removeEventListener("blur", release);
      frame = win.requestAnimationFrame(() => setHeld(null));
    };
    const press = (): void => {
      win.cancelAnimationFrame(frame);
      setHeld(shownRef.current);
      win.addEventListener("pointerup", release, true);
      win.addEventListener("pointercancel", release, true);
      win.addEventListener("blur", release);
    };
    target.addEventListener("pointerdown", press);
    return () => {
      target.removeEventListener("pointerdown", press);
      win.removeEventListener("pointerup", release, true);
      win.removeEventListener("pointercancel", release, true);
      win.removeEventListener("blur", release);
      win.cancelAnimationFrame(frame);
    };
  }, [targetRef]);

  return shown;
}

export function Markdown({
  className,
  nested,
  onRendered,
  runDataviewQueries = false,
  sourcePath,
  text,
  streaming = false,
}: MarkdownProps): React.ReactElement {
  const app = useApp();
  const targetRef = React.useRef<HTMLDivElement | null>(null);
  const fadeRef = React.useRef<StreamingTextFade | null>(null);
  if (streaming && !fadeRef.current) fadeRef.current = new StreamingTextFade();
  const shownText = useTextHeldWhilePressed(text, targetRef);

  React.useEffect(() => {
    const target = targetRef.current;
    if (!target) return;

    const component = new Component();
    let cancelled = false;
    component.load();
    if (!nested) target.classList.add("markdown-rendered");
    target.replaceChildren();
    void renderMarkdown(app, shownText, target, sourcePath, component, runDataviewQueries)
      .then(() => {
        if (cancelled) return;
        fadeRef.current?.apply(target);
        onRendered?.(target);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        logWarn("[Markdown] render failed", error);
        target.textContent = shownText;
      });

    return () => {
      cancelled = true;
      component.unload();
      target.replaceChildren();
    };
  }, [app, nested, onRendered, runDataviewQueries, shownText, sourcePath]);

  return <div className={cn(className)} ref={targetRef} />;
}
