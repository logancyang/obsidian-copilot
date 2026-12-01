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
      {/* Without a shelf, the greeting and message box center in the view instead of leaving its lower part empty.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/804
          In a short view the space above the greeting gives way faster than the shelf, so both keep some room.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/588 */}
      <div className={shelf ? "tw-h-1/5 tw-shrink-[3]" : "tw-flex-1"} />
      {/* The one-line short-pane picker sits close to the message box it picks for; the full picker keeps its room.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1078 */}
      <div className={compactHero ? "tw-shrink-0 tw-pb-2" : "tw-shrink-0 tw-pb-7"}>{hero}</div>
      <div className="tw-shrink-0">{composer}</div>
      {shelf ? (
        <div className="tw-flex tw-min-h-0 tw-flex-col tw-pt-6">{shelf}</div>
      ) : (
        <div className="tw-flex-1" />
      )}
    </>
  );
}
