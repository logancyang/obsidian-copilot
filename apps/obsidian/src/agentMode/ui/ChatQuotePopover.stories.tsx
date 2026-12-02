import type { ComponentProps } from "react";
import React from "react";
import {
  ChatQuoteCommentForm,
  ChatQuoteMenu,
  ChatQuotePopover,
  type OpenedChatQuote,
} from "@/agentMode/ui/ChatQuotePopover";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import type { Meta, StoryObj } from "@/lib/story";
import type { ChatSelectedTextContext } from "@/types/message";

type Props = ComponentProps<typeof ChatQuoteMenu>;

function OverPassage({
  highlighted = false,
  children,
}: {
  highlighted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="tw-pt-40">
      <Popover open>
        <PopoverAnchor asChild>
          <span
            className={
              highlighted
                ? "tw-bg-[color-mix(in_srgb,var(--interactive-accent)_40%,transparent)]"
                : "tw-bg-[var(--text-selection)]"
            }
          >
            Run the migration before the deploy.
          </span>
        </PopoverAnchor>
        <PopoverContent side="top" className="tw-w-auto tw-p-1">
          {children}
        </PopoverContent>
      </Popover>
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
): ChatSelectedTextContext {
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
  const [quotes, setQuotes] = React.useState<ChatSelectedTextContext[]>(SEEDED_QUOTES);
  const [opened, setOpened] = React.useState<OpenedChatQuote | null>(null);
  return (
    <div className="tw-flex tw-flex-col tw-gap-4 tw-pt-24">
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
        quotes={quotes}
        setQuotes={setQuotes}
        opened={opened}
        onOpenedChange={setOpened}
      />
    </div>
  );
}

const meta = {
  title: "Chat/Quote popover",
  component: ChatQuoteMenu,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
  args: { passage: "Run the migration before the deploy.", onAdd: () => {} },
} satisfies Meta<Props>;
export default meta;

export const Actions: StoryObj<Props> = {
  render: (args: Props) => (
    <OverPassage>
      <ChatQuoteMenu {...args} />
    </OverPassage>
  ),
};
export const Commenting: StoryObj<Props> = {
  args: { startCommenting: true },
  render: (args: Props) => (
    <OverPassage>
      <ChatQuoteMenu {...args} />
    </OverPassage>
  ),
};
export const CommentingOnLongPassage: StoryObj<Props> = {
  args: {
    startCommenting: true,
    passage:
      "Run the migration before the deploy, then check the dashboards for errors over the next hour. If the error rate goes above one percent, roll back and page the on-call engineer. Once it is stable, post a summary in the team channel with the timings and anything that surprised you.",
  },
  render: (args: Props) => (
    <OverPassage>
      <ChatQuoteMenu {...args} />
    </OverPassage>
  ),
};
export const EditingComment: StoryObj<Props> = {
  render: ({ passage }: Props) => (
    <OverPassage highlighted>
      <ChatQuoteCommentForm
        passage={passage}
        initialComment="Can we do it on Tuesday instead?"
        onSubmit={() => {}}
        onDelete={() => {}}
      />
    </OverPassage>
  ),
};
export const EditingQuote: StoryObj<Props> = {
  render: ({ passage }: Props) => (
    <OverPassage highlighted>
      <ChatQuoteCommentForm passage={passage} onSubmit={() => {}} onDelete={() => {}} />
    </OverPassage>
  ),
};
export const HighlightedPassages: StoryObj<Props> = { render: () => <QuotedTranscript /> };
