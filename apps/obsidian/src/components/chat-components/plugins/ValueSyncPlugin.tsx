import React from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $getRoot, $createParagraphNode, $createTextNode, $setSelection } from "lexical";

export const VALUE_SYNC_TAG = "copilot-value-sync";

interface ValueSyncPluginProps {
  value: string;
}

export function ValueSyncPlugin({ value }: ValueSyncPluginProps) {
  const [editor] = useLexicalComposerContext();

  React.useEffect(() => {
    editor.update(
      () => {
        const root = $getRoot();
        const currentText = root.getTextContent();

        if (currentText !== value) {
          root.clear();
          const paragraph = $createParagraphNode();
          if (value) {
            paragraph.append($createTextNode(value));
          }
          root.append(paragraph);
          // The same chat open in two panes shares its draft. Keeping a cursor here would move it out of the input being typed in.
          // https://github.com/logancyang/obsidian-copilot/issues/4667
          const input = editor.getRootElement();
          if (input !== input?.ownerDocument.activeElement) $setSelection(null);
        }
      },
      { tag: VALUE_SYNC_TAG }
    );
  }, [editor, value]);

  return null;
}
