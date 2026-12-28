import type { Meta, StoryObj } from "@/lib/story";
import { SlopCheckBar, type SlopCheckBarProps } from "@/slopCheck/ui/SlopCheckBar";
import { FRESH_READING, SMELLY_READING } from "@/slopCheck/ui/slopCheckFixtures";

const noop = () => {};

const meta = {
  title: "AI slop check/Bar",
  component: SlopCheckBar,
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
  args: {
    state: { kind: "ready", reading: SMELLY_READING, recheck: "none" },
    onStep: noop,
    onGoToPattern: noop,
    onGoToPassage: noop,
    onRestoreDismissed: noop,
    onRetry: noop,
    onOpenLicenseSettings: noop,
    onClose: noop,
  },
} satisfies Meta<SlopCheckBarProps>;
export default meta;

type Story = StoryObj<SlopCheckBarProps>;

export const MarksFound: Story = {};
export const Details: Story = { args: { startsExpanded: true, currentMark: 1 } };
export const NothingFound: Story = {
  args: { state: { kind: "ready", reading: FRESH_READING, recheck: "none" } },
};
export const Checking: Story = { args: { state: { kind: "checking", checked: 0, sentences: 24 } } };
export const CheckingLongNote: Story = {
  args: { state: { kind: "checking", checked: 160, sentences: 612 } },
};
export const Rechecking: Story = {
  args: { state: { kind: "ready", reading: SMELLY_READING, recheck: "running" } },
};
export const NothingToCheck: Story = { args: { state: { kind: "nothingToCheck" } } };
export const OtherLanguage: Story = { args: { state: { kind: "otherLanguage" } } };
export const Unreachable: Story = {
  args: { state: { kind: "failed", failure: "unreachable" } },
};
export const LicenseRefused: Story = { args: { state: { kind: "failed", failure: "license" } } };
export const LimitReached: Story = { args: { state: { kind: "failed", failure: "limit" } } };
export const ChangesNotChecked: Story = {
  args: { state: { kind: "ready", reading: SMELLY_READING, recheck: "unreachable" } },
};
