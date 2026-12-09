import { logWarn } from "@/logger";
import type { MiyoClient } from "@/miyo/MiyoClient";
import { MiyoServiceDiscovery } from "@/miyo/MiyoServiceDiscovery";
import type { MiyoMapStatus } from "@/miyo/ui/MiyoMapPanel";
import { withTimeout } from "@/utils";
import { requireNodeModule } from "@/utils/desktopRuntime";
import { openFileInTab } from "@/utils/openVaultPath";
import { getVaultBase, toVaultRelative } from "@/utils/vaultPath";
import { type App, normalizePath, Notice, requestUrl, TFile } from "obsidian";

const MAP_TIMEOUT_MS = 4_000;

export async function checkMiyoMap(
  previous: MiyoMapStatus | null,
  discovery: Pick<MiyoServiceDiscovery, "resolveBaseUrl"> = MiyoServiceDiscovery.getInstance()
): Promise<MiyoMapStatus> {
  const baseUrl = await discovery.resolveBaseUrl({ forceRefresh: true });
  if (!baseUrl) return { kind: "off" };
  let response: { status: number } | null;
  try {
    response = await withTimeout(
      () => requestUrl({ url: `${baseUrl}/map`, throw: false }).catch(() => null),
      MAP_TIMEOUT_MS,
      "Miyo Map check"
    );
  } catch {
    // A Miyo busy indexing can answer late; swapping the Map out would lose the place the user had zoomed to.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1104
    return previous ?? { kind: "off" };
  }
  if (response?.status === 200) return { kind: "live", baseUrl };
  // A Miyo from before the Map page answers 501 to the address, and telling its user to download Miyo would be wrong.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1104
  if (response?.status === 501) return { kind: "outdated" };
  return { kind: "off" };
}

export async function openMiyoMapFile(
  app: App,
  client: Pick<MiyoClient, "getFolder">,
  baseUrl: string,
  miyoPath: string
): Promise<void> {
  const [folderName, ...rest] = miyoPath.split("/");
  try {
    const folder = await client.getFolder(baseUrl, folderName);
    const vaultPath = folder?.absolute_path
      ? toPathInVault(app, [folder.absolute_path, ...rest].join("/"))
      : null;
    if (vaultPath === null) {
      new Notice(`This file is outside this vault. It is in the Miyo folder "${folderName}".`);
      return;
    }
    const file = app.vault.getAbstractFileByPath(vaultPath);
    if (!(file instanceof TFile)) {
      new Notice("This file is no longer in the vault.");
      return;
    }
    await openFileInTab(app, file);
  } catch (error) {
    logWarn("Could not open a file from the Miyo Map", error);
    new Notice("Could not open this file. Check that Miyo is running.");
  }
}

function toPathInVault(app: App, absolutePath: string): string | null {
  const vaultBase = getVaultBase(app);
  if (!vaultBase) return null;
  // Miyo stores folders with symlinks resolved, so a vault opened through a symlink matches only by its real path.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1104
  const realBase = requireNodeModule<typeof import("node:fs")>("fs").realpathSync(vaultBase);
  const relative = toVaultRelative(absolutePath, realBase);
  return relative === absolutePath ? null : normalizePath(relative);
}
