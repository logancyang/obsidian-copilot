import React from "react";

import { SelectedTextContext, WebTabContext } from "@/types/message";
import type { NoteRef } from "@copilot/protocol/messageContext";
import { ChatContextMenu } from "./ChatContextMenu";
import type { AtMentionSelection } from "./hooks/useAtMentionCategories";

interface ChatControlsProps {
  contextNotes: readonly NoteRef[];
  includeActiveNote: boolean;
  activeNote: NoteRef | null;
  includeActiveWebTab: boolean;
  activeWebTab: WebTabContext | null;
  contextUrls: string[];
  contextFolders: string[];
  contextWebTabs: WebTabContext[];
  selectedTextContexts?: SelectedTextContext[];
  lexicalEditorRef?: React.RefObject<{ focus: () => void }>;

  onAddToContext: (selection: AtMentionSelection) => void;
  onRemoveFromContext: (category: string, data: string) => void;

  hideAddContextButton?: boolean;
  isAgentMode?: boolean;
}

export const ContextControl: React.FC<ChatControlsProps> = ({
  contextNotes,
  includeActiveNote,
  activeNote,
  includeActiveWebTab,
  activeWebTab,
  contextUrls,
  contextFolders,
  contextWebTabs,
  selectedTextContexts,
  lexicalEditorRef,
  onAddToContext,
  onRemoveFromContext,
  hideAddContextButton,
  isAgentMode,
}) => {
  const handleRemoveContext = (category: string, data: string) => {
    onRemoveFromContext(category, data);
  };

  const handleTypeaheadSelect = (selection: AtMentionSelection) => {
    onAddToContext(selection);
  };

  return (
    <ChatContextMenu
      includeActiveNote={includeActiveNote}
      currentActiveFile={activeNote}
      includeActiveWebTab={includeActiveWebTab}
      activeWebTab={activeWebTab}
      contextNotes={contextNotes}
      onRemoveContext={handleRemoveContext}
      contextUrls={contextUrls}
      contextFolders={contextFolders}
      contextWebTabs={contextWebTabs}
      selectedTextContexts={selectedTextContexts}
      onTypeaheadSelect={handleTypeaheadSelect}
      lexicalEditorRef={lexicalEditorRef}
      hideAddContextButton={hideAddContextButton}
      isAgentMode={isAgentMode}
    />
  );
};
