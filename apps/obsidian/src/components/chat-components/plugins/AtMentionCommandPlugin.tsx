import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import type { NoteRef } from "@copilot/protocol/messageContext";
import { useApp } from "@/context";
import { TypeaheadMenuPortal } from "@/components/chat-components/TypeaheadMenuPortal";
import { useTypeaheadPlugin } from "@/components/chat-components/hooks/useTypeaheadPlugin";
import {
  $replaceTriggeredTextWithPill,
  type PillData,
} from "@/components/chat-components/utils/lexicalTextUtils";
import { loadNotePreview } from "@/components/chat-components/utils/notePreviewUtils";
import {
  useAtMentionCategories,
  AtMentionCategory,
  AtMentionOption,
  CategoryOption,
} from "@/components/chat-components/hooks/useAtMentionCategories";
import { useAtMentionSearch } from "@/components/chat-components/hooks/useAtMentionSearch";
import { AGENTS_MENTION_CATEGORY, agentMentionOptions } from "@/agents/ui/agentMentionOptions";
import { ChatAgentsContext, useMentionableAgents } from "@/agents/ui/chatAgents";
import { useLockedAgentMention } from "@/agents/ui/lockedCustomAgents";

function pillDataFor(option: AtMentionOption): PillData {
  switch (option.category) {
    case "activeNote":
      return { type: "active-note" };
    case "activeWebTab":
      return { type: "activeWebTab" };
    case "notes":
      return { type: "notes", title: option.title, data: option.data };
    case "customAgent":
      return { type: "customAgent", title: option.title, data: option.data };
    case "tools":
    case "folders":
      return { type: option.category, data: option.data };
    case "webTabs":
      return { type: "webTabs", data: option.data };
  }
}

interface AtMentionCommandPluginProps {
  showTools?: boolean;
  currentActiveFile?: NoteRef | null;
  isAgentMode?: boolean;
}

export function AtMentionCommandPlugin({
  showTools = false,
  currentActiveFile = null,
  isAgentMode = false,
}: AtMentionCommandPluginProps): JSX.Element {
  const app = useApp();
  const [editor] = useLexicalComposerContext();
  const [extendedState, setExtendedState] = useState<{
    mode: "category" | "search";
    selectedCategory?: AtMentionCategory;
  }>({
    mode: "category",
  });

  const [currentPreviewContent, setCurrentPreviewContent] = useState<string>("");

  const allCategoryOptions = useAtMentionCategories(showTools);
  const lockedAgentMention = useLockedAgentMention(isAgentMode);
  const mentionableAgents = useMentionableAgents();
  const { needsSetup, openProfile } = useContext(ChatAgentsContext);
  const agentsCategory =
    lockedAgentMention?.option ?? (mentionableAgents.length > 0 ? AGENTS_MENTION_CATEGORY : null);
  const availableCategoryOptions = useMemo(() => {
    const categories = allCategoryOptions.filter((c) => !c.isAction);
    return agentsCategory ? [agentsCategory, ...categories] : categories;
  }, [allCategoryOptions, agentsCategory]);

  const loadNoteContentForPreview = useCallback(
    async (note: NoteRef | null) => {
      setCurrentPreviewContent(note ? await loadNotePreview(app, note, 300) : "");
    },
    [app]
  );

  const [currentQuery, setCurrentQuery] = useState("");

  const contextResults = useAtMentionSearch(
    currentQuery,
    extendedState.mode,
    extendedState.selectedCategory,
    showTools,
    availableCategoryOptions,
    currentActiveFile
  );
  const searchResults = useMemo(() => {
    const inAgents = extendedState.selectedCategory === "agents";
    if (!inAgents && (extendedState.mode === "search" || !currentQuery)) return contextResults;
    const agentOptions = lockedAgentMention
      ? agentMentionOptions(lockedAgentMention.agents, currentQuery, () => "Supporter preview")
      : agentMentionOptions(mentionableAgents, currentQuery, (agent) =>
          needsSetup?.has(agent.slug) ? "Needs setup" : undefined
        );
    // A first-level search lists matching agents above notes: a vault has few agents, and a name match is almost always the one meant.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/947
    return inAgents ? agentOptions : [...agentOptions, ...contextResults];
  }, [
    extendedState.selectedCategory,
    extendedState.mode,
    lockedAgentMention,
    mentionableAgents,
    needsSetup,
    currentQuery,
    contextResults,
  ]);

  const isAtMentionOption = useCallback(
    (option: CategoryOption | AtMentionOption): option is AtMentionOption => {
      return "data" in option;
    },
    []
  );

  const isCategoryOption = useCallback(
    (option: CategoryOption | AtMentionOption): option is CategoryOption => {
      return "icon" in option && !("data" in option);
    },
    []
  );

  const closeMenuRef = useRef(() => {});
  const handleSelect = useCallback(
    (option: CategoryOption | AtMentionOption) => {
      // The locked row opens the upsell and puts nothing in the message; it closes the menu itself because a license check that grants custom agents opens no dialog to take focus.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/582
      if (lockedAgentMention && option.lockedNote) {
        closeMenuRef.current();
        lockedAgentMention.choose();
        return;
      }
      // An agent whose model can't run on this device opens its profile, which says why and what to fix, instead of joining the message.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/962
      if (option.lockedNote && option.category === "customAgent" && isAtMentionOption(option)) {
        closeMenuRef.current();
        openProfile?.(option.data);
        return;
      }
      if (extendedState.mode === "category" && isCategoryOption(option) && !currentQuery) {
        setExtendedState((prev) => ({
          ...prev,
          mode: "search",
          selectedCategory: option.category,
        }));
        return;
      }

      if (isAtMentionOption(option)) {
        if (!option.isAction) {
          editor.update(() => {
            $replaceTriggeredTextWithPill("@", pillDataFor(option));
          });
        }
      }
    },
    [
      lockedAgentMention,
      openProfile,
      extendedState.mode,
      currentQuery,
      isCategoryOption,
      isAtMentionOption,
      editor,
    ]
  );

  const onStateChangeCallback = useCallback((newState: { query: string; isOpen: boolean }) => {
    setCurrentQuery(newState.query);
    if (!newState.isOpen) {
      setExtendedState({
        mode: "category",
        selectedCategory: undefined,
      });
    }
  }, []);

  const { state, handleHighlight, closeMenu } = useTypeaheadPlugin({
    triggerConfig: {
      char: "@",
      allowWhitespace: true,
    },
    options: searchResults,
    onSelect: handleSelect,
    onStateChange: onStateChangeCallback,
  });
  closeMenuRef.current = closeMenu;

  const selectedFile = useMemo<NoteRef | null>(() => {
    const selectedOption = searchResults[state.selectedIndex];
    if (
      selectedOption &&
      isAtMentionOption(selectedOption) &&
      selectedOption.category === "notes"
    ) {
      return selectedOption.data;
    }
    return null;
  }, [state.selectedIndex, searchResults, isAtMentionOption]);

  useEffect(() => {
    void loadNoteContentForPreview(selectedFile);
  }, [selectedFile, loadNoteContentForPreview]);

  const displayOptions = useMemo(() => {
    return searchResults.map((option, index) => {
      if (
        index === state.selectedIndex &&
        isAtMentionOption(option) &&
        option.category === "notes"
      ) {
        return {
          ...option,
          content: currentPreviewContent,
        };
      }
      return option;
    });
  }, [searchResults, state.selectedIndex, currentPreviewContent, isAtMentionOption]);

  return (
    <>
      {state.isOpen && (
        <TypeaheadMenuPortal
          options={displayOptions}
          selectedIndex={state.selectedIndex}
          onSelect={handleSelect}
          onHighlight={handleHighlight}
          range={state.range}
          query={state.query}
          showPreview={
            searchResults[state.selectedIndex] &&
            isAtMentionOption(searchResults[state.selectedIndex]) &&
            searchResults[state.selectedIndex].category === "notes"
          }
          mode={extendedState.mode}
        />
      )}
    </>
  );
}
