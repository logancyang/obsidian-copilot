import { cn } from "@/lib/utils";
import React from "react";

interface CopilotSearchIconProps {
  className?: string;
}

export const CopilotSearchIcon: React.FC<CopilotSearchIconProps> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={cn("tw-shrink-0", className)}
  >
    <path d="M11 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9l5 5v3" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M8 7h2" />
    <path d="M8 11h1" />
    <circle cx="15" cy="15" r="3.5" />
    <path d="m16.75 18.03 1.75 3.03" />
  </svg>
);
