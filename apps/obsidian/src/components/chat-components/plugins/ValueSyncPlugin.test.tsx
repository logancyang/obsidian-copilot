import { ValueSyncPlugin } from "@/components/chat-components/plugins/ValueSyncPlugin";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { EditorRefPlugin } from "@lexical/react/LexicalEditorRefPlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { PlainTextPlugin } from "@lexical/react/LexicalPlainTextPlugin";
import { act, render, screen } from "@testing-library/react";
import { $getRoot, $getSelection, type LexicalEditor } from "lexical";
import React from "react";

const TWO_PANES_ISSUE = "https://github.com/logancyang/obsidian-copilot/issues/4667";

describe("ValueSyncPlugin", () => {
  describe("ValueSyncPlugin()", () => {
    beforeAll(() => {
      Range.prototype.getBoundingClientRect = () => document.body.getBoundingClientRect();
    });

    const editorRef: React.MutableRefObject<LexicalEditor | null> = { current: null };

    function Input({ value }: { value: string }) {
      return (
        <>
          <LexicalComposer
            initialConfig={{
              namespace: "test",
              onError: (error) => {
                throw error;
              },
            }}
          >
            <PlainTextPlugin
              contentEditable={<ContentEditable data-testid="input" />}
              ErrorBoundary={LexicalErrorBoundary}
            />
            <EditorRefPlugin editorRef={editorRef} />
            <ValueSyncPlugin value={value} />
          </LexicalComposer>
          <textarea data-testid="other-pane" />
        </>
      );
    }

    function renderWithCursor(value: string) {
      const view = render(<Input value={value} />);
      const editor = editorRef.current!;
      act(() => {
        screen.getByTestId("input").focus();
        editor.update(() => void $getRoot().selectEnd(), { discrete: true });
      });
      return { editor, setValue: (next: string) => view.rerender(<Input value={next} />) };
    }

    const cursor = (editor: LexicalEditor) => editor.read(() => $getSelection());
    const text = (editor: LexicalEditor) => editor.read(() => $getRoot().getTextContent());

    it("shows the new value", () => {
      const { editor, setValue } = renderWithCursor("my pc");
      setValue("my pc is");
      expect(text(editor)).toBe("my pc is");
    });

    it("keeps the cursor in an input that has the focus", () => {
      const { editor, setValue } = renderWithCursor("my pc");
      setValue("");
      expect(cursor(editor)).not.toBeNull();
    });

    it(`${TWO_PANES_ISSUE} gives up its cursor when the value was typed in another pane`, () => {
      const { editor, setValue } = renderWithCursor("my pc");
      const other = screen.getByTestId("other-pane");
      act(() => other.focus());
      // Lexical reads the cursor back from the page except while an input event is running, which is when a typed draft arrives. https://github.com/logancyang/obsidian-copilot/issues/4667
      other.addEventListener("input", () => setValue("my pca"));
      act(() => void other.dispatchEvent(new Event("input", { bubbles: true })));
      expect(text(editor)).toBe("my pca");
      expect(cursor(editor)).toBeNull();
    });
  });
});
