# Miyo Map

The user's files as a map of topics, drawn by Miyo, in its own tab. While Miyo can't show it, the same tab plays a sample map and says what to do.

## Sub-features

- mm-live: with Miyo running on this computer, the tab shows Miyo's map of every folder in Miyo.
- mm-open-file: opening a file from the map opens the note in a main tab, or a notice names the Miyo folder of a file outside this vault.
- mm-off: with Miyo off or not installed, `See your notes as a map` shows with a sample map, `Download Miyo`, and `Open Miyo`.
- mm-switch: the tab moves between the sample and the live map by itself when Miyo starts or stops.
- mm-outdated: with a Miyo too old to serve the map, `Update Miyo to see your map` shows with `Open Miyo`.
- mm-phone: on a phone or tablet, the sample shows with `Download Miyo` and a line that the user's own map needs a computer.

## How to get to it

- The `Open Miyo Map` command.
- `Open Miyo Map` in Obsidian's left ribbon.

## Driving it

- Live: start Miyo with a few indexed folders, close its window, and choose `Open Miyo Map`. The map fills a main tab. Choose it again: the same tab is revealed. Drag the tab to the right sidebar: the map fits, and the status bar does not cover its controls.
- Open a file: pick a topic in the map, then one of its typical files. The note opens in a main tab. Pick a file from a Miyo folder outside this vault: a notice reads `This file is outside this vault.` and names the folder.
- Miyo off: quit Miyo and open the tab. The sample plays. `Download Miyo` opens the Miyo website, and `Open Miyo` opens the app.
- Switch: with the tab open, quit Miyo. Within 10 seconds the sample replaces the map. Start Miyo: the map returns without reopening the tab.
- Too old: with a Miyo from before the map could show in Obsidian, the tab shows `Update Miyo to see your map`.
- Phone or tablet: choose `Open Miyo Map`. The sample plays and only `Download Miyo` shows.

## Gotchas

- The tab follows the Miyo on this computer only. Copilot's Miyo connection, whether off or set to a remote server, does not change it.
- A hidden tab does not look for Miyo, so one brought back to the front can take a few seconds to switch.
