import { ProjectConfig } from "@/aiParams";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { err2String, randomUUID } from "@/utils";
import { Notice, type App } from "obsidian";
import React, { useState } from "react";

interface AgentProjectCreateFormProps {
  onSave: (data: { name: string }) => Promise<void>;
  onCancel: () => void;
}

export function AgentProjectCreateForm({
  onSave,
  onCancel,
}: AgentProjectCreateFormProps): React.ReactElement {
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const canSave = name.trim().length > 0 && !isSaving;

  const handleSave = async () => {
    if (name.trim().length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      await onSave({ name: name.trim() });
    } catch (e) {
      new Notice(err2String(e));
    } finally {
      setIsSaving(false);
    }
  };

  const nameInput = (
    <Input
      type="text"
      value={name}
      onChange={(e) => setName(e.target.value)}
      placeholder="Project name"
      autoFocus
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          void handleSave();
        }
      }}
      className="tw-w-full"
    />
  );

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      <FormField label="Name" required>
        {nameInput}
      </FormField>
      <div className="tw-flex tw-justify-end tw-gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={isSaving}>
          Cancel
        </Button>
        <Button variant="default" onClick={() => void handleSave()} disabled={!canSave}>
          {isSaving ? "Saving..." : "Create"}
        </Button>
      </div>
    </div>
  );
}

export function makeNewProjectConfig(name: string): ProjectConfig {
  const now = Date.now();
  return {
    id: randomUUID(),
    name,
    systemPrompt: "",
    contextSource: { inclusions: "", exclusions: "", webUrls: "", youtubeUrls: "" },
    created: now,
    UsageTimestamps: now,
  };
}

export async function createNamedProject(app: App, name: string): Promise<string> {
  const project = makeNewProjectConfig(name);
  await ProjectFileManager.getInstance(app).createProject(project);
  return project.id;
}
