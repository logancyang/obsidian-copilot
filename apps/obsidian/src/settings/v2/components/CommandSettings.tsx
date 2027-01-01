import { useChatBackendModelOptions } from "@/hooks/useChatBackendModelOptions";
import { QuickCommandModelSetting } from "@/settings/v2/components/ui/QuickCommandModelSetting";
import React, { useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useCustomCommands } from "@/commands/state";
import { MobileCard, MobileCardDropdownAction } from "@/components/ui/mobile-card";
import { CopyPlus, GripVertical, PenLine, Plus, Trash2 } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { cn } from "@/lib/utils";
import { logError } from "@/logger";
import { updateSetting, useSettingsValue } from "@/settings/model";
import { PromptSortStrategy } from "@/types";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { EMPTY_COMMAND } from "@/commands/constants";
import { CustomCommandManager } from "@/commands/customCommandManager";
import { CustomCommandSettingsModal } from "@/commands/CustomCommandSettingsModal";
import { generateCopyCommandName, sortCommandsByOrder } from "@/commands/customCommandUtils";
import { generateDefaultCommands } from "@/commands/migrator";
import { CustomCommand } from "@/commands/type";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { useApp } from "@/context";
import { SettingItem } from "@/components/ui/setting-item";
import { SettingPageHeading, SettingSection } from "@/components/ui/setting-section";
import { Notice } from "obsidian";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";

const MobileCommandCard: React.FC<{
  command: CustomCommand;
  commands: CustomCommand[];
  onUpdate: (newCommand: CustomCommand, prevCommandTitle: string) => void | Promise<void>;
  onRemove: (command: CustomCommand) => void | Promise<void>;
  onCopy: (command: CustomCommand) => void | Promise<void>;
  containerRef: React.RefObject<HTMLDivElement>;
}> = ({ command, commands, onUpdate, onRemove, onCopy, containerRef }) => {
  const app = useApp();
  const handleEdit = (cmd: CustomCommand) => {
    const modal = new CustomCommandSettingsModal(app, commands, cmd, async (updatedCommand) => {
      await onUpdate(updatedCommand, cmd.title);
    });
    modal.open();
  };

  const dropdownActions: MobileCardDropdownAction<CustomCommand>[] = [
    {
      icon: <PenLine className="tw-size-4" />,
      label: "Edit",
      onClick: handleEdit,
    },
    {
      icon: <CopyPlus className="tw-size-4" />,
      label: "Duplicate",
      onClick: onCopy,
    },
    {
      icon: <Trash2 className="tw-size-4" />,
      label: "Delete",
      onClick: (cmd) => {
        new ConfirmModal(
          app,
          () => onRemove(cmd),
          `Are you sure you want to delete the command "${cmd.title}"? This will permanently remove the command file and cannot be undone.`,
          "Delete Command",
          "Delete",
          "Cancel"
        ).open();
      },
      variant: "destructive",
    },
  ];

  const expandedContent = (
    <div className="tw-flex tw-flex-wrap tw-justify-around">
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
        <div className="tw-flex tw-items-center tw-gap-1">
          <span className="tw-text-sm tw-font-medium">Right-click</span>
          <HelpTooltip
            content={
              <div className="tw-max-w-xs tw-text-xs">
                Shows the command when you right-click in the editor.
              </div>
            }
          />
        </div>
        <Checkbox
          checked={command.showInContextMenu}
          onCheckedChange={(checked) => {
            void onUpdate(
              {
                ...command,
                showInContextMenu: checked === true,
              },
              command.title
            );
          }}
        />
      </div>
      <div className="tw-flex tw-items-center tw-justify-between  tw-gap-2">
        <div className="tw-flex tw-items-center tw-gap-1">
          <span className="tw-text-sm tw-font-medium">Slash menu</span>
          <HelpTooltip
            content={
              <div className="tw-max-w-xs tw-text-xs">Shows the command in the chat's / menu.</div>
            }
          />
        </div>
        <Checkbox
          checked={command.showInSlashMenu}
          onCheckedChange={safeAsyncHandler(async (checked) =>
            onUpdate(
              {
                ...command,
                showInSlashMenu: checked === true,
              },
              command.title
            )
          )}
        />
      </div>
    </div>
  );

  return (
    <MobileCard
      id={command.title}
      item={command}
      title={command.title}
      isDraggable
      isExpandable
      expandedContent={expandedContent}
      primaryAction={{
        icon: <PenLine className="tw-size-4" />,
        onClick: handleEdit,
        tooltip: "Edit command",
      }}
      dropdownActions={dropdownActions}
      containerRef={containerRef}
    />
  );
};

const ROW_BORDER_CLASS = cn("tw-border-0 tw-border-b tw-border-solid tw-border-border");

const SortableTableRow: React.FC<{
  command: CustomCommand;
  commands: CustomCommand[];
  onUpdate: (newCommand: CustomCommand, prevCommandTitle: string) => void | Promise<void>;
  onRemove: (command: CustomCommand) => void | Promise<void>;
  onCopy: (command: CustomCommand) => void | Promise<void>;
}> = ({ command, commands, onUpdate, onRemove, onCopy }) => {
  const app = useApp();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: command.title,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleDelete = () => {
    void onRemove(command);
  };

  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      className={cn(
        ROW_BORDER_CLASS,
        "last:tw-border-b-0",
        isDragging &&
          "tw-relative tw-z-[100] tw-cursor-grabbing tw-shadow-lg tw-backdrop-blur-sm tw-border-accent/50"
      )}
    >
      <TableCell className="tw-px-4 tw-font-medium">
        <div className="tw-flex tw-items-center tw-gap-2.5">
          <div {...attributes} {...listeners} className="tw-flex tw-cursor-grab tw-text-faint">
            <GripVertical className="tw-size-3.5" />
          </div>
          {command.title}
        </div>
      </TableCell>
      <TableCell className="tw-text-center">
        <Checkbox
          checked={command.showInContextMenu}
          onCheckedChange={(checked) => {
            void onUpdate(
              {
                ...command,
                showInContextMenu: checked === true,
              },
              command.title
            );
          }}
          className="tw-mx-auto"
        />
      </TableCell>
      <TableCell className="tw-text-center">
        <Checkbox
          checked={command.showInSlashMenu}
          onCheckedChange={safeAsyncHandler(async (checked) =>
            onUpdate(
              {
                ...command,
                showInSlashMenu: checked === true,
              },
              command.title
            )
          )}
          className="tw-mx-auto"
        />
      </TableCell>
      <TableCell className="tw-text-center">
        <div className="tw-flex tw-justify-center tw-space-x-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              const modal = new CustomCommandSettingsModal(
                app,
                commands,
                command,
                async (updatedCommand) => {
                  await onUpdate(updatedCommand, command.title);
                }
              );
              modal.open();
            }}
            aria-label="Edit command"
          >
            <PenLine className="tw-size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={safeAsyncHandler(async () => onCopy(command))}
            aria-label="Duplicate command"
          >
            <CopyPlus className="tw-size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              new ConfirmModal(
                app,
                handleDelete,
                `Are you sure you want to delete the command "${command.title}"? This will permanently remove the command file and cannot be undone.`,
                "Delete Command",
                "Delete",
                "Cancel"
              ).open();
            }}
            aria-label="Delete command"
          >
            <Trash2 className="tw-size-3.5" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
};

export const CommandSettings: React.FC = () => {
  const app = useApp();
  const rawCommands = useCustomCommands();
  const commands = useMemo(() => {
    return sortCommandsByOrder([...rawCommands]);
  }, [rawCommands]);

  const settings = useSettingsValue();
  const { options, resolveSelectionId } = useChatBackendModelOptions(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleUpdate = async (newCommand: CustomCommand, prevCommandTitle: string) => {
    await CustomCommandManager.getInstance().updateCommand(newCommand, prevCommandTitle);
  };

  const handleCreate = async (newCommand: CustomCommand) => {
    await CustomCommandManager.getInstance().createCommand(newCommand);
  };

  const handleRemove = async (command: CustomCommand) => {
    try {
      await CustomCommandManager.getInstance().deleteCommand(command);

      new Notice(`Command "${command.title}" deleted successfully!`);
    } catch (error) {
      logError("Failed to delete command:", error);
      new Notice("Failed to delete command. Please try again.");
      throw error;
    }
  };

  const handleCopy = async (command: CustomCommand) => {
    try {
      const copyName = generateCopyCommandName(command.title, commands);
      const copiedCommand: CustomCommand = {
        ...command,
        title: copyName,
      };
      await CustomCommandManager.getInstance().createCommand(copiedCommand, {
        autoOrder: false,
      });
    } catch (error) {
      logError("Failed to duplicate command:", error);
      new Notice("Failed to duplicate command. Please try again.");
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const activeIndex = commands.findIndex((command) => command.title === active.id);
    const overIndex = commands.findIndex((command) => command.title === over.id);

    if (activeIndex === -1 || overIndex === -1) {
      return;
    }

    const newCommands = [...commands];
    const [movedCommand] = newCommands.splice(activeIndex, 1);
    newCommands.splice(overIndex, 0, movedCommand);

    await CustomCommandManager.getInstance().reorderCommands(newCommands);
  };

  const renderMobileView = () => (
    <div className="tw-relative @lg/settings:tw-hidden">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={(event) => void handleDragEnd(event)}
      >
        <SortableContext
          items={commands.map((command) => command.title)}
          strategy={verticalListSortingStrategy}
        >
          <div className="tw-space-y-2">
            {commands.length === 0 ? (
              <div className="tw-rounded-lg tw-border tw-border-border tw-bg-primary tw-p-8 tw-text-center tw-text-muted">
                No custom commands yet.
              </div>
            ) : (
              commands.map((command) => (
                <MobileCommandCard
                  key={command.title}
                  command={command}
                  commands={commands}
                  onUpdate={handleUpdate}
                  onRemove={handleRemove}
                  onCopy={handleCopy}
                  containerRef={containerRef}
                />
              ))
            )}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );

  return (
    <div ref={containerRef}>
      <section className="tw-flex tw-flex-col tw-gap-5">
        <SettingPageHeading
          title="Custom commands"
          description="Saved prompts. Run them from the right-click menu or by typing / in chat."
        />

        <SettingSection>
          <QuickCommandModelSetting
            value={resolveSelectionId(settings.quickCommandModelKey)}
            options={options}
            onChange={(value) => updateSetting("quickCommandModelKey", value || undefined)}
          />
          <SettingItem
            type="switch"
            title="Command templating"
            description="Fill in variables like {activenote} or {#tag}."
            checked={settings.enableCustomPromptTemplating}
            onCheckedChange={(checked) => {
              updateSetting("enableCustomPromptTemplating", checked);
            }}
          />
          <SettingItem
            type="select"
            title="Command sort order"
            value={settings.promptSortStrategy}
            onChange={(value) => updateSetting("promptSortStrategy", value)}
            options={[
              { label: "Recency", value: PromptSortStrategy.TIMESTAMP },
              { label: "Alphabetical", value: PromptSortStrategy.ALPHABETICAL },
              { label: "Manual", value: PromptSortStrategy.MANUAL },
            ]}
            controlClassName="@lg/settings:tw-w-[220px]"
          />
        </SettingSection>

        <div className="tw-flex tw-flex-col tw-gap-5">
          <div className="tw-flex tw-w-full tw-justify-end tw-gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() =>
                new ConfirmModal(
                  app,
                  generateDefaultCommands,
                  "This will add default commands to your custom prompts folder. Do you want to continue?",
                  "Generate default commands"
                ).open()
              }
            >
              Generate defaults
            </Button>
            <Button
              variant="default"
              size="md"
              onClick={() => {
                const newCommand: CustomCommand = {
                  ...EMPTY_COMMAND,
                };
                const modal = new CustomCommandSettingsModal(
                  app,
                  commands,
                  newCommand,
                  async (updatedCommand) => {
                    await handleCreate(updatedCommand);
                  }
                );
                modal.open();
              }}
            >
              <Plus className="tw-size-3.5" />
              Add command
            </Button>
          </div>

          <div className="tw-hidden tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-primary @lg/settings:tw-block">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={(event) => void handleDragEnd(event)}
            >
              <Table>
                <TableHeader className="tw-text-xs">
                  <TableRow className={ROW_BORDER_CLASS}>
                    <TableHead className="tw-px-4 tw-text-normal">Name</TableHead>
                    <TableHead className="tw-w-20 tw-whitespace-nowrap tw-text-center">
                      Right-click
                    </TableHead>
                    <TableHead className="tw-w-20 tw-whitespace-nowrap tw-text-center">
                      Slash menu
                    </TableHead>
                    <TableHead className="tw-w-32 tw-text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <SortableContext
                  items={commands.map((command) => command.title)}
                  strategy={verticalListSortingStrategy}
                >
                  <TableBody>
                    {commands.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="tw-py-8 tw-text-center tw-text-muted">
                          No custom commands yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      commands.map((command) => (
                        <SortableTableRow
                          key={command.title}
                          command={command}
                          commands={commands}
                          onUpdate={handleUpdate}
                          onRemove={handleRemove}
                          onCopy={handleCopy}
                        />
                      ))
                    )}
                  </TableBody>
                </SortableContext>
              </Table>
            </DndContext>
          </div>

          {renderMobileView()}
        </div>
      </section>
    </div>
  );
};
