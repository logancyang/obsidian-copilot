import type { Meta, StoryObj } from "@/lib/story";
import React, { type ComponentProps } from "react";
import { ChatFindBar } from "./ChatFindBar";
import { chatFind } from "./testing/chatFindFixtures";

type Props = ComponentProps<typeof ChatFindBar>;

const meta = {
  title: "Chat/Find bar",
  component: ChatFindBar,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
  args: { find: chatFind() },
} satisfies Meta<Props>;
export default meta;

const overTabRow = (args: Props) => (
  <div className="tw-relative tw-h-9">
    <ChatFindBar {...args} />
  </div>
);

export const Matches: StoryObj<Props> = { render: overTabRow };

export const NoResults: StoryObj<Props> = {
  args: { find: chatFind({ query: "parquet", current: -1, total: 0 }) },
  render: overTabRow,
};

export const JustOpened: StoryObj<Props> = {
  args: { find: chatFind({ query: "", current: -1, total: 0 }) },
  render: overTabRow,
};
