import type { Meta, StoryObj } from "@/lib/story";
import {
  DebuggingSupportSection,
  type DebuggingSupportSectionProps,
} from "./DebuggingSupportSection";

const meta = {
  title: "Settings/Debugging & Support Section",
  component: DebuggingSupportSection,
  args: {
    debug: false,
    frameLogEnabled: true,
    onDebugChange: () => {},
    onFrameLogChange: () => {},
    onReportIssue: () => {},
    offerFeedbackCards: true,
    onOfferFeedbackCardsChange: () => {},
    onOpenFrameLog: () => {},
    onClearFrameLog: () => {},
  },
  parameters: { gallery: { host: "settings-tab", layout: "padded" } },
} satisfies Meta<DebuggingSupportSectionProps>;
export default meta;

export const FreshInstall: StoryObj<DebuggingSupportSectionProps> = {};

export const ActivityLogOff: StoryObj<DebuggingSupportSectionProps> = {
  args: { frameLogEnabled: false },
};

export const BothLogsOn: StoryObj<DebuggingSupportSectionProps> = {
  args: { debug: true, frameLogEnabled: true },
};
