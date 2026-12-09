import { ChatQuotePopoverContent } from "@/agentMode/ui/ChatQuotePopover";
import type { Meta, StoryObj } from "@/lib/story";
import {
  NoteSelectionActions,
  type NoteSelectionActionsProps,
} from "@/noteQuotes/ui/NoteSelectionActions";
import React from "react";

function OverSelection(props: NoteSelectionActionsProps) {
  const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
  const passage = React.useRef<HTMLSpanElement>(null);
  return (
    <div ref={setContainer} className="tw-pt-40">
      <span ref={passage} className="tw-bg-[var(--text-selection)]">
        We ship the beta on Friday afternoon.
      </span>
      {container && (
        <ChatQuotePopoverContent target={passage} container={container} onClose={() => {}}>
          <NoteSelectionActions {...props} />
        </ChatQuotePopoverContent>
      )}
    </div>
  );
}

const meta = {
  title: "Notes/Selection toolbar",
  component: NoteSelectionActions,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
  args: { onAdd: () => {}, onQuickAsk: () => {} },
} satisfies Meta<NoteSelectionActionsProps>;
export default meta;

export const WithQuickAsk: StoryObj<NoteSelectionActionsProps> = {
  render: (args: NoteSelectionActionsProps) => <OverSelection {...args} />,
};
export const AddToChatOnly: StoryObj<NoteSelectionActionsProps> = {
  args: { onQuickAsk: undefined },
  render: (args: NoteSelectionActionsProps) => <OverSelection {...args} />,
};
