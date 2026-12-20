import { AgentTasksProvider } from "@/agentMode/ui/AgentTasksContext";
import { TaskCard } from "@/agentMode/ui/TaskCard";
import { makeCommandTask, makeTask } from "@/agentMode/ui/testing/taskFixtures";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE_749 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/749";

describe("TaskCard", () => {
  it(`shows a subagent's type and title, and that it is running only to screen readers beside the spinner (${ISSUE_749})`, () => {
    render(<TaskCard task={makeTask()} onOpen={jest.fn()} />);

    expect(screen.getByText("general-purpose · Count words in Welcome")).toBeTruthy();
    expect(screen.getByText("Running").classList.contains("tw-sr-only")).toBe(true);
  });

  it.each([
    ["completed", "Completed"],
    ["failed", "Failed"],
    ["stopped", "Stopped"],
  ] as const)(
    `shows a %s task's final status by its icon, in words only to screen readers, and no result text (${ISSUE_749})`,
    (status, label) => {
      render(
        <TaskCard
          task={makeCommandTask({ status, summary: "Background command done" })}
          onOpen={jest.fn()}
        />
      );

      expect(screen.getByText("Print 30 progress lines")).toBeTruthy();
      expect(screen.getByText(label).classList.contains("tw-sr-only")).toBe(true);
      expect(screen.queryByText("Background command done")).toBeNull();
    }
  );

  it("https://github.com/logancyang/obsidian-copilot/issues/5049 shows the model and effort a subagent reports when it names the chat's current model", () => {
    render(
      <AgentTasksProvider
        tasks={[]}
        openTask={jest.fn()}
        currentModel={{
          baseModelId: "claude-haiku-9",
          displayName: "Haiku 9",
          effort: "high",
        }}
      >
        <TaskCard task={makeTask({ model: "claude-haiku-9" })} onOpen={jest.fn()} />
      </AgentTasksProvider>
    );

    expect(screen.getByText("Haiku 9 · high")).toBeTruthy();
  });

  it("https://github.com/logancyang/obsidian-copilot/issues/5049 shows a subagent's other model without borrowing the chat's effort", () => {
    render(
      <AgentTasksProvider
        tasks={[]}
        openTask={jest.fn()}
        currentModel={{
          baseModelId: "claude-opus-9",
          displayName: "Opus 9",
          effort: "high",
        }}
      >
        <TaskCard
          task={makeTask({ model: "claude-haiku-9", modelEffort: "low" })}
          onOpen={jest.fn()}
        />
      </AgentTasksProvider>
    );

    expect(screen.getByText("claude-haiku-9 · low")).toBeTruthy();
    expect(screen.queryByText("Opus 9")).toBeNull();
  });

  it(`opens the task's view when clicked, whether running or finished (${ISSUE_749})`, () => {
    const onOpen = jest.fn();
    render(<TaskCard task={makeTask({ status: "completed" })} onOpen={onOpen} />);

    fireEvent.click(screen.getByRole("button"));

    expect(onOpen).toHaveBeenCalledWith("call-1");
  });
});
