import React, { useMemo } from "react";
import type { NoteRef } from "@copilot/protocol/messageContext";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import { FileText, Wrench, Folder, Globe, Paperclip } from "lucide-react";
import { TypeaheadOption } from "@/components/chat-components/TypeaheadMenuContent";
import type { WebTabContext } from "@/types/message";

export type AtMentionCategory =
  | "customAgent"
  | "notes"
  | "tools"
  | "folders"
  | "activeNote"
  | "webTabs"
  | "activeWebTab"
  | "files"
  | "agents";

export type AtMentionItem =
  | { category: "notes" | "activeNote"; data: NoteRef }
  | { category: "folders" | "tools" | "customAgent"; data: string }
  | { category: "webTabs" | "activeWebTab"; data: WebTabContext };

export type AtMentionSelection = AtMentionItem | { category: "files" };

export type AtMentionOption = TypeaheadOption & AtMentionItem & { isAction?: boolean };

export interface CategoryOption extends TypeaheadOption {
  category: AtMentionCategory;
  icon: React.ReactNode;
  isAction?: boolean;
}

const CATEGORY_OPTIONS: CategoryOption[] = [
  {
    key: "notes",
    title: "Notes",
    subtitle: "Reference notes in your vault",
    category: "notes",
    icon: <FileText className="tw-size-4" />,
  },
  {
    key: "webTabs",
    title: "Web tabs",
    subtitle: "Reference open browser tabs",
    category: "webTabs",
    icon: <Globe className="tw-size-4" />,
  },
  {
    key: "tools",
    title: "Tools",
    subtitle: "AI tools and commands",
    category: "tools",
    icon: <Wrench className="tw-size-4" />,
  },
  {
    key: "folders",
    title: "Folders",
    subtitle: "Reference vault folders",
    category: "folders",
    icon: <Folder className="tw-size-4" />,
  },
  {
    key: "files",
    title: "Files",
    subtitle: "Attach files from your computer",
    category: "files",
    icon: <Paperclip className="tw-size-4" />,
    isAction: true,
  },
];

export function shouldShowAtMentionTools(args: {
  isCopilotPlus: boolean;
  isAgentMode: boolean;
}): boolean {
  return args.isCopilotPlus && !args.isAgentMode;
}

export function useAtMentionCategories(showTools: boolean = false): CategoryOption[] {
  return useMemo(() => {
    return CATEGORY_OPTIONS.filter((cat) => {
      if (cat.category === "tools") {
        return showTools;
      }
      if (cat.category === "webTabs") {
        return isDesktopRuntime();
      }
      return true;
    });
  }, [showTools]);
}
