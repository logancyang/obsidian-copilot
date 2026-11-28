import React, { useCallback, useEffect, useState } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import type { NoteRef } from "@copilot/protocol/messageContext";
import { useApp } from "@/context";
import { TypeaheadMenuPortal } from "@/components/chat-components/TypeaheadMenuPortal";
import { useNoteSearch, NoteSearchOption } from "@/components/chat-components/hooks/useNoteSearch";
import {
  useTypeaheadPlugin,
  TypeaheadState,
} from "@/components/chat-components/hooks/useTypeaheadPlugin";
import { $replaceTriggeredTextWithPill } from "@/components/chat-components/utils/lexicalTextUtils";
import { NotePreviewCache } from "@/components/chat-components/utils/notePreviewUtils";

interface NoteCommandPluginProps {
  currentActiveFile?: NoteRef | null;
}

export function NoteCommandPlugin({
  currentActiveFile = null,
}: NoteCommandPluginProps): JSX.Element {
  const app = useApp();
  const [editor] = useLexicalComposerContext();
  const [currentQuery, setCurrentQuery] = useState("");

  const [previewCache] = useState(() => new NotePreviewCache(app));
  const [previewContent, setPreviewContent] = useState<Map<string, string>>(() => new Map());

  const loadNoteContent = useCallback(
    async (file: NoteRef): Promise<string> => {
      try {
        const content = await previewCache.getOrLoadContent(file);
        setPreviewContent((prev) => {
          const newMap = new Map(prev);
          newMap.set(file.path, content);
          return newMap;
        });
        return content;
      } catch {
        const errorMsg = "Failed to load content";
        setPreviewContent((prev) => {
          const newMap = new Map(prev);
          newMap.set(file.path, errorMsg);
          return newMap;
        });
        return errorMsg;
      }
    },
    [previewCache]
  );

  const searchResults = useNoteSearch(currentQuery, {}, currentActiveFile);

  const filteredNotes = searchResults.map((note) => ({
    ...note,
    content: previewContent.get(note.file.path) || "",
  }));

  const handleSelect = useCallback(
    (option: NoteSearchOption) => {
      if (option.category === "activeNote") {
        editor.update(() => {
          $replaceTriggeredTextWithPill("[[", { type: "active-note" });
        });
      } else {
        editor.update(() => {
          $replaceTriggeredTextWithPill("[[", {
            type: "notes",
            title: option.title,
            data: option.file,
          });
        });
      }
    },
    [editor]
  );

  const { state, handleHighlight } = useTypeaheadPlugin({
    triggerConfig: {
      char: "[[",
      multiChar: true,
      allowWhitespace: true,
    },
    options: filteredNotes,
    onSelect: handleSelect,
    onStateChange: (newState: TypeaheadState) => {
      setCurrentQuery(newState.query);
    },
    onHighlight: (_index: number, option: NoteSearchOption) => {
      if (option && !previewContent.has(option.file.path)) {
        void loadNoteContent(option.file);
      }
    },
  });

  useEffect(() => {
    if (filteredNotes.length > 0 && !previewContent.has(filteredNotes[0].file.path)) {
      void loadNoteContent(filteredNotes[0].file);
    }
  }, [filteredNotes, previewContent, loadNoteContent]);

  return (
    <>
      {state.isOpen && (
        <TypeaheadMenuPortal
          options={filteredNotes}
          selectedIndex={state.selectedIndex}
          onSelect={handleSelect}
          onHighlight={handleHighlight}
          range={state.range}
          query={state.query}
          showPreview={true}
        />
      )}
    </>
  );
}
