import type { NoteRef } from "@copilot/protocol/messageContext";

const copies = new WeakMap<NoteRef, NoteRef>();

// A vault file object lives on through renames, so its plain copy is reused only while the path and basename still match.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1008
export function toNoteRef(file: NoteRef): NoteRef {
  const copy = copies.get(file);
  if (copy && copy.path === file.path && copy.basename === file.basename) return copy;
  const ref = { path: file.path, basename: file.basename };
  copies.set(file, ref);
  return ref;
}
