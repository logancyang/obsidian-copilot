import { EMPTY_PICKER_CATALOG, type PickerCatalog } from "@copilot/protocol/pickerCatalog";
import type { SliceOp } from "@copilot/protocol/session";
import type { ChatTab } from "@copilot/protocol/tabs";

export interface HostState<T extends ChatTab = ChatTab> {
  pickerCatalog: PickerCatalog;
  tabs: readonly T[];
  isCreatingChat: boolean;
}

export const EMPTY_HOST_STATE: HostState<never> = Object.freeze({
  pickerCatalog: EMPTY_PICKER_CATALOG,
  tabs: Object.freeze([]),
  isCreatingChat: false,
});

export type HostOp<T extends ChatTab = ChatTab> = SliceOp<HostState<T>>;
