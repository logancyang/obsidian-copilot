import type { Meta, StoryObj } from "@/lib/story";
import type { ComponentProps } from "react";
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

export const Matches: StoryObj<Props> = {};

export const FourDigits: StoryObj<Props> = {
  args: { find: chatFind({ query: "quoted fields with commas", current: 999, total: 1000 }) },
};

export const NoResults: StoryObj<Props> = {
  args: { find: chatFind({ query: "parquet", current: -1, total: 0 }) },
};

export const JustOpened: StoryObj<Props> = {
  args: { find: chatFind({ query: "", current: -1, total: 0 }) },
};
