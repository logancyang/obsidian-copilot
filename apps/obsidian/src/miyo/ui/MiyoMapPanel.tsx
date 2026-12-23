import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { createProductUrl, PRODUCT_URLS } from "@/lib/productLinks";
import { Download } from "lucide-react";
import React, { useEffect, useId, useRef, useState } from "react";

export type MiyoMapStatus =
  | { kind: "live"; baseUrl: string }
  | { kind: "off" }
  | { kind: "outdated" }
  | { kind: "needs-computer" };

export interface MiyoMapPanelProps {
  status: MiyoMapStatus | null;
  onOpenFile: (baseUrl: string, miyoPath: string) => void;
  onOpenMiyo: () => void;
}

const SAMPLE_URL =
  "https://images.brevilabs.com/newsletters/copilot-plugin/miyo-map/miyo-map-sample-044dee9f.mp4";
const SAMPLE_STILL_URL =
  "https://images.brevilabs.com/newsletters/copilot-plugin/miyo-map/miyo-map-sample-still-adbabbc1.webp";

const INTRO = {
  off: {
    title: "See your notes as a map",
    description:
      "Miyo is a free app that groups your files by topic and draws them as a map you can explore. It runs on your computer. When it is open, your own map appears here.",
    canDownload: true,
    canOpen: true,
  },
  outdated: {
    title: "Update Miyo to see your map",
    description:
      "Miyo is running, but this version can't show its map in Obsidian yet. Open Miyo to update it.",
    canDownload: false,
    canOpen: true,
  },
  "needs-computer": {
    title: "See your notes as a map",
    description:
      "Miyo is a free app that groups your files by topic and draws them as a map you can explore. Your own map needs Obsidian and Miyo on a computer.",
    canDownload: true,
    canOpen: false,
  },
} as const;

export function MiyoMapPanel({
  status,
  onOpenFile,
  onOpenMiyo,
}: MiyoMapPanelProps): React.ReactElement | null {
  const [sampleFailed, setSampleFailed] = useState(false);
  const reducedMotion = useReducedMotion();
  if (!status) return null;
  if (status.kind === "live") return <LiveMap baseUrl={status.baseUrl} onOpenFile={onOpenFile} />;

  const { title, description, canDownload, canOpen } = INTRO[status.kind];
  return (
    <div className="tw-flex tw-size-full tw-overflow-y-auto tw-px-4 tw-py-6">
      <div className="tw-m-auto tw-flex tw-w-full tw-max-w-xl tw-flex-col tw-gap-4">
        {/* Offline, the sample cannot load; the words and buttons still lead to Miyo without a broken player. https://github.com/Brevilabs/obsidian-copilot-private/issues/1104 */}
        {/* Reduced motion keeps the sample still until the user plays it. https://github.com/Brevilabs/obsidian-copilot-private/issues/1104 */}
        {!sampleFailed && (
          <video
            autoPlay={!reducedMotion}
            className="tw-block tw-h-auto tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-border"
            height={600}
            loop
            muted
            onError={() => setSampleFailed(true)}
            playsInline
            poster={SAMPLE_STILL_URL}
            src={SAMPLE_URL}
            width={960}
          />
        )}
        <div className="tw-flex tw-flex-col tw-gap-1.5">
          <div className="tw-text-ui-larger tw-font-semibold tw-text-normal">{title}</div>
          <div className="tw-text-ui-medium tw-leading-normal tw-text-muted">{description}</div>
        </div>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {canDownload && (
            <Button asChild>
              <a
                className="tw-no-underline hover:tw-no-underline"
                href={createProductUrl(PRODUCT_URLS.MIYO, "miyo_map")}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download className="tw-size-4" />
                Download Miyo
              </a>
            </Button>
          )}
          {canOpen && (
            <Button variant={canDownload ? "secondary" : "default"} onClick={onOpenMiyo}>
              Open Miyo
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

interface LiveMapProps {
  baseUrl: string;
  onOpenFile: MiyoMapPanelProps["onOpenFile"];
}

function LiveMap({ baseUrl, onOpenFile }: LiveMapProps): React.ReactElement {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const labelId = useId();

  useEffect(() => {
    const frame = frameRef.current;
    // In a pop-out window the Map's messages reach that window, not the main one.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1104
    const ownerWindow = frame?.ownerDocument.defaultView;
    if (!frame || !ownerWindow) return;
    const receive = (event: MessageEvent<unknown>): void => {
      // Any page open in Obsidian can post messages here, so only this frame at Miyo's address may open files.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1104
      if (event.source !== frame.contentWindow || event.origin !== new URL(baseUrl).origin) return;
      const message = event.data as { type?: unknown; path?: unknown } | null;
      if (message?.type === "miyo:open-file" && typeof message.path === "string") {
        onOpenFile(baseUrl, message.path);
      }
    };
    ownerWindow.addEventListener("message", receive);
    return () => ownerWindow.removeEventListener("message", receive);
  }, [baseUrl, onOpenFile]);

  return (
    <>
      <span id={labelId} className="tw-sr-only">
        Miyo Map
      </span>
      <iframe
        ref={frameRef}
        aria-labelledby={labelId}
        className="tw-block tw-size-full tw-border-none [color-scheme:inherit]"
        sandbox="allow-scripts allow-same-origin"
        src={`${baseUrl}/map`}
      />
    </>
  );
}
