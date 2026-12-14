import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import React from "react";

export type AgentFaceSize = "xs" | "s" | "m" | "l" | "xl" | "xxl";

const FACE_SIZE_CLASS: Record<AgentFaceSize, string> = {
  xs: "tw-size-4",
  s: "tw-size-5",
  m: "tw-size-7",
  l: "tw-size-9",
  xl: "tw-size-16",
  xxl: "tw-size-[88px]",
};

const SELECTED_FACE_CLASS =
  "tw-outline tw-outline-[3px] tw-outline-offset-2 tw-outline-[color:var(--interactive-accent)]";

export const LOCKED_FACE_CLASS = "tw-opacity-50 tw-grayscale";

const FACE_BADGE_CLASS =
  "tw-absolute -tw-bottom-1 -tw-right-1 tw-flex tw-size-5 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-border tw-bg-primary tw-text-muted";

function LockBadge(): React.ReactElement {
  return (
    <span className={FACE_BADGE_CLASS}>
      <Lock className="tw-size-3" />
    </span>
  );
}

export interface AgentFaceProps {
  src: string;
  size: AgentFaceSize;
  selected?: boolean;
  locked?: boolean;
  className?: string;
}

export function AgentFace({
  src,
  size,
  selected,
  locked,
  className,
}: AgentFaceProps): React.ReactElement {
  const face = (
    <img
      src={src}
      alt=""
      draggable={false}
      className={cn(
        "tw-shrink-0 tw-rounded-full tw-bg-primary tw-object-cover",
        FACE_SIZE_CLASS[size],
        selected && SELECTED_FACE_CLASS,
        locked && LOCKED_FACE_CLASS,
        !locked && className
      )}
    />
  );
  if (!locked) return face;
  return (
    <span className={cn("tw-relative tw-inline-flex tw-shrink-0", className)}>
      {face}
      <LockBadge />
    </span>
  );
}
