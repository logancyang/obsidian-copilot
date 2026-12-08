import React from "react";

interface AgentLandingStackProps {
  hero: React.ReactNode;
  composer: React.ReactNode;
  shelf?: React.ReactNode;
  compactHero?: boolean;
}

export function AgentLandingStack({
  hero,
  composer,
  shelf,
  compactHero,
}: AgentLandingStackProps): React.ReactElement {
  return (
    <>
      {/* The picker, message box and shelf center as one block; a shorter view takes the space above and below
          first, and only then the shelf. https://github.com/Brevilabs/obsidian-copilot-private/issues/1078 */}
      <div className="tw-flex-1" />
      {/* The one-line short-pane picker sits close to the message box it picks for, with room above it so it doesn't
          crowd the chat tabs. https://github.com/Brevilabs/obsidian-copilot-private/issues/1078
          The full picker gets as much room above as below it, so its face never touches the tabs in a short pane.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1107 */}
      <div className={compactHero ? "tw-shrink-0 tw-pb-2 tw-pt-5" : "tw-shrink-0 tw-pb-7 tw-pt-6"}>
        {hero}
      </div>
      <div className="tw-shrink-0">{composer}</div>
      {shelf && <div className="tw-flex tw-min-h-0 tw-flex-col tw-pt-6">{shelf}</div>}
      <div className="tw-flex-1" />
    </>
  );
}
