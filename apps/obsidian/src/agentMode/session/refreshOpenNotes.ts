import { TextFileView, type App, type TFile } from "obsidian";

function openTextFiles(app: App): Set<TFile> {
  const files = new Set<TFile>();
  app.workspace.iterateAllLeaves(({ view }) => {
    if (view instanceof TextFileView && view.file) files.add(view.file);
  });
  return files;
}

async function refreshIfStale(app: App, file: TFile): Promise<void> {
  const onDisk = await app.vault.adapter.stat(file.path);
  if (!onDisk) return;
  if (onDisk.mtime === file.stat.mtime && onDisk.size === file.stat.size) return;
  // Obsidian can miss an agent's edit and later save the open editor's old text over it. Appending nothing leaves the file
  // untouched but makes Obsidian check it and reload the editor, merging in unsaved typing. https://github.com/logancyang/obsidian-copilot/issues/4865
  await app.vault.append(file, "");
}

export async function refreshOpenNotes(app: App): Promise<void> {
  await Promise.all([...openTextFiles(app)].map((file) => refreshIfStale(app, file)));
}
