import type { ComponentProps } from "react";
import React from "react";
import {
  ChatQuoteCommentForm,
  ChatQuoteActions,
  ChatQuotePopover,
  ChatQuotePopoverContent,
  type OpenedChatQuote,
} from "@/agentMode/ui/ChatQuotePopover";
import type { Meta, StoryObj } from "@/lib/story";
import type { ChatReplyQuoteContext } from "@/types/message";

type Props = ComponentProps<typeof ChatQuoteCommentForm>;

function OverPassage({
  highlighted = false,
  children,
}: {
  highlighted?: boolean;
  children: React.ReactNode;
}) {
  const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
  const passage = React.useRef<HTMLSpanElement>(null);
  return (
    <div ref={setContainer} className="tw-pt-40">
      <span
        ref={passage}
        className={
          highlighted
            ? "tw-bg-[color-mix(in_srgb,var(--interactive-accent)_40%,transparent)]"
            : "tw-bg-[var(--text-selection)]"
        }
      >
        Run the migration before the deploy.
      </span>
      {container && (
        <ChatQuotePopoverContent target={passage} container={container} onClose={() => {}}>
          {children}
        </ChatQuotePopoverContent>
      )}
    </div>
  );
}

const REPLY =
  "Run the migration before the deploy, then watch the dashboards for errors over the next hour.";
const FOLLOW_UP =
  "If the error rate goes above one percent, roll back and page the on-call engineer.";

function quoteOf(
  messageId: string,
  message: string,
  text: string,
  comment?: string
): ChatReplyQuoteContext {
  const start = message.indexOf(text);
  return {
    id: `${messageId}-${start}`,
    sourceType: "chat",
    content: text,
    anchor: { messageId, start, end: start + text.length, text },
    ...(comment ? { comment } : {}),
  };
}

const SEEDED_QUOTES = [
  quoteOf("reply", REPLY, "Run the migration before the deploy"),
  quoteOf(
    "follow-up",
    FOLLOW_UP,
    "roll back and page the on-call engineer",
    "Who is on call this week?"
  ),
];

function QuotedTranscript() {
  const [chat, setChat] = React.useState<HTMLDivElement | null>(null);
  const [quotes, setQuotes] = React.useState<ChatReplyQuoteContext[]>(SEEDED_QUOTES);
  const [opened, setOpened] = React.useState<OpenedChatQuote | null>(null);
  const [panel, setPanel] = React.useState<HTMLDivElement | null>(null);
  return (
    <div ref={setPanel} className="tw-flex tw-flex-col tw-gap-4 tw-pt-24">
      <div ref={setChat} className="tw-flex tw-select-text tw-flex-col tw-gap-3 tw-text-sm">
        <div data-message-id="reply">
          <p className="tw-m-0">{REPLY}</p>
        </div>
        <div data-message-id="follow-up">
          <p className="tw-m-0">{FOLLOW_UP}</p>
        </div>
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-1">
        {quotes.map((quote) => (
          <button
            type="button"
            key={quote.id}
            className="tw-text-xs"
            onClick={(event) => setOpened({ id: quote.id, badge: event.currentTarget })}
          >
            {quote.comment ?? quote.content}
          </button>
        ))}
      </div>
      <ChatQuotePopover
        scopeEl={chat}
        container={panel}
        quotes={quotes}
        setQuotes={setQuotes}
        opened={opened}
        onOpenedChange={setOpened}
      />
    </div>
  );
}

const LONG_PASSAGE =
  "Run the migration before the deploy, then check the dashboards for errors over the next hour. If the error rate goes above one percent, roll back and page the on-call engineer. Once it is stable, post a summary in the team channel with the timings and anything that surprised you.";

const meta = {
  title: "Chat/Quote popover",
  component: ChatQuoteCommentForm,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
  args: { passage: "Run the migration before the deploy.", onSubmit: () => {}, onDelete: () => {} },
} satisfies Meta<Props>;
export default meta;

export const Actions: StoryObj<Props> = {
  render: () => (
    <OverPassage>
      <ChatQuoteActions onAdd={() => {}} />
    </OverPassage>
  ),
};
export const NoteSelectionActions: StoryObj<Props> = {
  render: () => (
    <OverPassage>
      <ChatQuoteActions onAdd={() => {}} onQuickAsk={() => {}} />
    </OverPassage>
  ),
};
export const Commenting: StoryObj<Props> = {
  render: (args: Props) => (
    <OverPassage highlighted>
      <ChatQuoteCommentForm {...args} />
    </OverPassage>
  ),
};
export const CommentingOnLongPassage: StoryObj<Props> = {
  args: { passage: LONG_PASSAGE },
  render: (args: Props) => (
    <OverPassage highlighted>
      <ChatQuoteCommentForm {...args} />
    </OverPassage>
  ),
};
export const EditingComment: StoryObj<Props> = {
  args: { initialComment: "Can we do it on Tuesday instead?" },
  render: (args: Props) => (
    <OverPassage highlighted>
      <ChatQuoteCommentForm {...args} />
    </OverPassage>
  ),
};
export const HighlightedPassages: StoryObj<Props> = { render: () => <QuotedTranscript /> };
