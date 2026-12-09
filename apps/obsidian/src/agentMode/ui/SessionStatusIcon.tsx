import { Bell, CircleHelp, LoaderCircle } from "lucide-react";
import React from "react";

export type SessionStatus = "idle" | "running" | "waiting" | "unread";

export const SessionStatusIcon: React.FC<{ status: SessionStatus; isSessionOpen?: boolean }> = ({
  status,
  isSessionOpen,
}) => {
  switch (status) {
    case "running":
      return (
        <span className="tw-flex tw-shrink-0">
          <LoaderCircle className="tw-size-3.5 tw-animate-spin tw-text-accent" />
          <span className="tw-sr-only">Responding</span>
        </span>
      );
    case "waiting":
      return (
        <span className="tw-flex tw-shrink-0">
          <CircleHelp className="tw-size-3.5 tw-text-error" />
          <span className="tw-sr-only">Waiting for permission</span>
        </span>
      );
    case "unread":
      return (
        <span className="tw-flex tw-shrink-0">
          <Bell className="tw-size-3.5 tw-text-accent" />
          <span className="tw-sr-only">Unread result</span>
        </span>
      );
    case "idle":
      return isSessionOpen ? (
        <span className="tw-size-2 tw-shrink-0 tw-rounded-full tw-bg-change-inserted">
          <span className="tw-sr-only">Running</span>
        </span>
      ) : null;
  }
};
