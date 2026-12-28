import type { Meta, StoryObj } from "@/lib/story";
import { SlopCheckPanel, type SlopCheckPanelProps } from "@/slopCheck/ui/SlopCheckPanel";
import { FRESH_READING, SMELLY_READING } from "@/slopCheck/ui/slopCheckFixtures";
import type { SlopCheckState } from "@/slopCheck/ui/slopCheckState";

const noop = () => {};
const showing = (state: SlopCheckState, openedId?: string): Partial<SlopCheckPanelProps> => ({
  panel: { kind: "open", note: "Moving our weekly meeting", state, openedId },
});

const meta = {
  title: "AI slop check/Panel",
  component: SlopCheckPanel,
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
  args: {
    panel: { kind: "start" },
    onCheck: noop,
    onStop: noop,
    onToggleMark: noop,
    onDismiss: noop,
    onRestoreDismissed: noop,
    onRetry: noop,
    onOpenLicenseSettings: noop,
  },
} satisfies Meta<SlopCheckPanelProps>;
export default meta;

type Story = StoryObj<SlopCheckPanelProps>;

export const NoNote: Story = { args: { panel: { kind: "noNote" } } };
export const Start: Story = {};
export const StartLongNote: Story = { args: { panel: { kind: "start", longNote: 12_480 } } };
export const MarksFound: Story = {
  args: showing({ kind: "ready", reading: SMELLY_READING, recheck: "none" }),
};
export const MarkOpen: Story = {
  args: showing(
    { kind: "ready", reading: SMELLY_READING, recheck: "none" },
    SMELLY_READING.marks[0].id
  ),
};
export const NothingFound: Story = {
  args: showing({ kind: "ready", reading: FRESH_READING, recheck: "none" }),
};
export const Checking: Story = {
  args: showing({ kind: "checking", checked: 0, sentences: 24 }),
};
export const CheckingLongNote: Story = {
  args: showing({ kind: "checking", checked: 160, sentences: 612 }),
};
export const Rechecking: Story = {
  args: showing({ kind: "ready", reading: SMELLY_READING, recheck: "running" }),
};
export const NothingToCheck: Story = { args: showing({ kind: "nothingToCheck" }) };
export const OtherLanguage: Story = { args: showing({ kind: "otherLanguage" }) };
export const Unreachable: Story = { args: showing({ kind: "failed", failure: "unreachable" }) };
export const LicenseRefused: Story = { args: showing({ kind: "failed", failure: "license" }) };
export const LimitReached: Story = { args: showing({ kind: "failed", failure: "limit" }) };
export const ChangesNotChecked: Story = {
  args: showing({ kind: "ready", reading: SMELLY_READING, recheck: "unreachable" }),
};
