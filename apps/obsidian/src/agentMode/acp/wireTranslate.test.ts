import type { RequestPermissionRequest, SessionNotification } from "@agentclientprotocol/sdk";
import type { PermissionOption } from "@/agentMode/session/types";
import {
  acpNotificationToEvents,
  acpPermissionRequestToPrompt,
  acpUpdateToSessionUpdate,
  isFailedToolUpdate,
  isOpencodeChildUpdateNotification,
  opencodeChildEndStatus,
  opencodeChildStatus,
} from "./wireTranslate";

const SESSION_ID = "sess-1";

function notification(update: Record<string, unknown>): SessionNotification {
  return { sessionId: SESSION_ID, update } as unknown as SessionNotification;
}

function update(update: Record<string, unknown>): SessionNotification["update"] {
  return update as SessionNotification["update"];
}

function opencodeMarker(
  compaction: Record<string, unknown>,
  childSession?: Record<string, unknown>
): SessionNotification {
  return notification({
    sessionUpdate: "session_info_update",
    _meta: {
      "opencode/compaction": compaction,
      ...(childSession ? { "opencode/child-session": childSession } : {}),
    },
  });
}

const VALID_TODOS = [
  { content: "Brainstorm autumn imagery", status: "in_progress", priority: "high" },
  { content: "Draft the haiku", status: "pending", priority: "high" },
  { content: "Review and polish", status: "pending", priority: "medium" },
];

const testAcpNotificationToEvents = () => {
  it("translates a user message chunk into a user_message_chunk event carrying its text and message id", () => {
    const events = acpNotificationToEvents(
      notification({
        sessionUpdate: "user_message_chunk",
        messageId: "msg-1",
        content: { type: "text", text: "hi" },
      })
    );

    expect(events).toEqual([
      {
        sessionId: SESSION_ID,
        update: {
          sessionUpdate: "user_message_chunk",
          content: { type: "text", text: "hi" },
          messageId: "msg-1",
        },
      },
    ]);
  });

  it.each([
    ["plan_update", { plan: { type: "markdown", planId: "plan-1", content: "# Plan" } }],
    ["plan_removed", { planId: "plan-1" }],
  ])(
    "drops a %s so the plan-approval card stays the only place a proposed plan renders (https://github.com/Brevilabs/obsidian-copilot-private/issues/551)",
    (sessionUpdate, fields) => {
      expect(acpNotificationToEvents(notification({ sessionUpdate, ...fields }))).toEqual([]);
    }
  );

  it("appends a plan event after a todowrite tool_call carrying rawInput.todos", () => {
    const events = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call",
        toolCallId: "call-1",
        title: "todowrite",
        kind: "other",
        status: "in_progress",
        rawInput: { todos: VALID_TODOS },
      })
    );
    expect(events).toHaveLength(2);
    expect(events[0].update.sessionUpdate).toBe("tool_call");
    expect(events[1].update).toEqual({
      sessionUpdate: "plan",
      entries: [
        { content: "Brainstorm autumn imagery", status: "in_progress", priority: "high" },
        { content: "Draft the haiku", status: "pending", priority: "high" },
        { content: "Review and polish", status: "pending", priority: "medium" },
      ],
    });
    expect(events.every((e) => e.sessionId === SESSION_ID)).toBe(true);
  });

  it("accepts a titleless tool_call_update once its id was registered as todowrite", () => {
    const ids = new Set<string>();
    acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call",
        toolCallId: "call-1",
        title: "todowrite",
        rawInput: { todos: VALID_TODOS },
      }),
      ids
    );
    const events = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "call-1",
        rawInput: { todos: VALID_TODOS },
      }),
      ids
    );
    expect(events).toHaveLength(2);
    expect(events[1].update.sessionUpdate).toBe("plan");
  });

  it("rejects updates whose present title is not the native todowrite tool", () => {
    for (const title of ["3 todos", "bash", "mcp__tracker__todowrite"]) {
      const events = acpNotificationToEvents(
        notification({
          sessionUpdate: "tool_call_update",
          toolCallId: "call-1",
          title,
          rawInput: { todos: VALID_TODOS },
        })
      );
      expect(events).toHaveLength(1);
    }
  });

  it("continues synthesizing for a renamed/titleless update once the id is registered", () => {
    const ids = new Set<string>();
    const first = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call",
        toolCallId: "call-7",
        title: "todowrite",
        rawInput: { todos: VALID_TODOS },
      }),
      ids
    );
    expect(first).toHaveLength(2);
    const renamed = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "call-7",
        title: "3 todos",
        rawInput: { todos: [{ content: "Brainstorm autumn imagery", status: "completed" }] },
      }),
      ids
    );
    expect(renamed).toHaveLength(2);
    expect(renamed[1].update).toEqual({
      sessionUpdate: "plan",
      entries: [{ content: "Brainstorm autumn imagery", status: "completed", priority: "medium" }],
    });
  });

  it("does not synthesize for an unregistered id carrying a todos-shaped payload", () => {
    const ids = new Set<string>();
    const events = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "other-tool",
        rawInput: { todos: VALID_TODOS },
      }),
      ids
    );
    expect(events).toHaveLength(1);
  });

  it("ignores malformed todos and never appends for non-tool updates", () => {
    expect(
      acpNotificationToEvents(
        notification({
          sessionUpdate: "tool_call",
          toolCallId: "call-1",
          title: "todowrite",
          rawInput: { todos: [{ content: "", status: "pending" }, { status: "in_progress" }, "x"] },
        })
      )
    ).toHaveLength(1);
    expect(
      acpNotificationToEvents(
        notification({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "hello" },
        })
      )
    ).toHaveLength(1);
  });

  it("emits an empty plan when a registered todo call reports todos: [] (a clear)", () => {
    const ids = new Set<string>();
    acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call",
        toolCallId: "call-9",
        title: "todowrite",
        rawInput: { todos: VALID_TODOS },
      }),
      ids
    );
    const cleared = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "call-9",
        title: "0 todos",
        rawInput: { todos: [] },
      }),
      ids
    );
    expect(cleared).toHaveLength(2);
    expect(cleared[1].update).toEqual({ sessionUpdate: "plan", entries: [] });
  });

  it("attaches the file texts Copilot's OpenCode plugin recorded before a tool wrote them https://github.com/Brevilabs/obsidian-copilot-private/issues/687", () => {
    const originalFiles = { "/vault/a.md": "before\n", "/vault/new.md": null };

    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "call-1",
        status: "completed",
        rawOutput: { metadata: { files: [], copilot: { originalFiles } } },
      })
    );

    expect(event.update).toMatchObject({ originalFiles });
  });

  it("attaches no file texts when a tool result has none or they are not text", () => {
    const toolResult = (rawOutput: unknown) =>
      acpNotificationToEvents(
        notification({ sessionUpdate: "tool_call_update", toolCallId: "call-1", rawOutput })
      )[0].update;

    expect(toolResult(undefined)).not.toHaveProperty("originalFiles");
    expect(toolResult({ metadata: { files: [] } })).not.toHaveProperty("originalFiles");
    expect(
      toolResult({ metadata: { copilot: { originalFiles: { "/vault/a.md": 42 } } } })
    ).not.toHaveProperty("originalFiles");
  });

  const issue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/735";
  const mcpResult = (text: string) => ({
    result: { content: [{ type: "text", text }], structuredContent: null, _meta: null },
    error: null,
  });
  const asContent = (text: string) => [{ type: "content", content: { type: "text", text } }];

  it(`keeps the result text codex-acp reports only in rawOutput.result.content on a completed update (${issue})`, () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "exec-1",
        status: "completed",
        rawOutput: mcpResult('{"results":[],"count":0}'),
      })
    );

    expect(event.update).toMatchObject({ content: asContent('{"results":[],"count":0}') });
  });

  it(`keeps the error text of a failed MCP call (${issue})`, () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "exec-1",
        status: "failed",
        rawOutput: mcpResult("Miyo search failed. Details: net::ERR_CONNECTION_REFUSED"),
      })
    );

    expect(event.update).toMatchObject({
      status: "failed",
      content: asContent("Miyo search failed. Details: net::ERR_CONNECTION_REFUSED"),
    });
  });

  it(`keeps the result text of a call replayed from history as one completed tool_call (${issue})`, () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call",
        toolCallId: "exec-1",
        title: "mcp.obsidian-copilot.miyo_search",
        status: "completed",
        rawOutput: mcpResult('{"results":[],"count":0}'),
      })
    );

    expect(event.update).toMatchObject({
      status: "completed",
      content: asContent('{"results":[],"count":0}'),
    });
  });

  it.each(["tool_call_update", "tool_call"] as const)(
    `reports an OpenCode %s that completed with metadata.error as failed (${issue})`,
    (sessionUpdate) => {
      const [event] = acpNotificationToEvents(
        notification({
          sessionUpdate,
          toolCallId: "exec-1",
          status: "completed",
          rawOutput: { metadata: { error: true, truncated: false } },
        })
      );

      expect(event.update).toMatchObject({ status: "failed" });
    }
  );

  it("keeps a completed call completed when its metadata flags no error", () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "exec-1",
        status: "completed",
        rawOutput: { metadata: { truncated: false } },
      })
    );

    expect(event.update).toMatchObject({ status: "completed" });
  });

  it("prefers the update's own content over rawOutput.result.content", () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "exec-1",
        content: asContent("own"),
        rawOutput: mcpResult("raw"),
      })
    );

    expect(event.update).toMatchObject({ content: asContent("own") });
  });

  it("adds no content when the result has no text parts", () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "tool_call_update",
        toolCallId: "exec-1",
        rawOutput: { result: { content: [{ type: "image", data: "x" }] }, error: null },
      })
    );

    expect((event.update as { content?: unknown }).content).toBeUndefined();
  });

  it.each([
    ["available_commands_update", { availableCommands: [] }],
    ["notice", { message: "retrying" }],
  ])(
    "emits no event for an unmapped %s update so it cannot clear an agent-generated title (https://github.com/Brevilabs/obsidian-copilot-private/issues/632)",
    (sessionUpdate, fields) => {
      expect(acpNotificationToEvents(notification({ sessionUpdate, ...fields }))).toEqual([]);
    }
  );

  it("maps a session_info_update carrying a title to a title event", () => {
    expect(
      acpNotificationToEvents(notification({ sessionUpdate: "session_info_update", title: "x" }))
    ).toEqual([
      { sessionId: SESSION_ID, update: { sessionUpdate: "session_info_update", title: "x" } },
    ]);
  });

  it("maps a session_info_update with an explicit null title to a title-clearing event (https://github.com/Brevilabs/obsidian-copilot-private/issues/632)", () => {
    expect(
      acpNotificationToEvents(notification({ sessionUpdate: "session_info_update", title: null }))
    ).toEqual([
      { sessionId: SESSION_ID, update: { sessionUpdate: "session_info_update", title: null } },
    ]);
  });

  it("maps a session_info_update without a title, such as an opencode compaction marker, to an event that omits the title so the chat title survives (https://github.com/Brevilabs/obsidian-copilot-private/issues/632)", () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "session_info_update",
        _meta: { opencode: { compaction: { phase: "started" } } },
      })
    );
    expect(event.update).toEqual({ sessionUpdate: "session_info_update" });
  });

  it.each(["in_progress", "completed", "failed", "cancelled"])(
    "maps a %s compaction_update to a compaction event keyed by its compactionId (https://github.com/Brevilabs/obsidian-copilot-private/issues/636)",
    (status) => {
      expect(
        acpNotificationToEvents(
          notification({ sessionUpdate: "compaction_update", compactionId: "cmp-1", status })
        )
      ).toEqual([
        {
          sessionId: SESSION_ID,
          update: { sessionUpdate: "compaction", id: "cmp-1", status, trigger: "auto" },
        },
      ]);
    }
  );

  it("passes a failed compaction_update's error through to the compaction event", () => {
    expect(
      acpNotificationToEvents(
        notification({
          sessionUpdate: "compaction_update",
          compactionId: "cmp-1",
          status: "failed",
          error: "context too large",
        })
      )
    ).toEqual([
      {
        sessionId: SESSION_ID,
        update: {
          sessionUpdate: "compaction",
          id: "cmp-1",
          status: "failed",
          trigger: "auto",
          error: "context too large",
        },
      },
    ]);
  });

  it("labels a compaction_update with the trigger the caller supplies", () => {
    const [event] = acpNotificationToEvents(
      notification({
        sessionUpdate: "compaction_update",
        compactionId: "cmp-1",
        status: "in_progress",
      }),
      undefined,
      "manual"
    );

    expect(event.update).toMatchObject({ sessionUpdate: "compaction", trigger: "manual" });
  });

  it("emits no event for a compaction_update with an unknown status because the status set is open (https://github.com/Brevilabs/obsidian-copilot-private/issues/636)", () => {
    expect(
      acpNotificationToEvents(
        notification({
          sessionUpdate: "compaction_update",
          compactionId: "cmp-1",
          status: "paused",
        })
      )
    ).toEqual([]);
  });

  it("emits no event for a compaction_summary_chunk because the compaction row shows no summary text (https://github.com/Brevilabs/obsidian-copilot-private/issues/636)", () => {
    expect(
      acpNotificationToEvents(
        notification({
          sessionUpdate: "compaction_summary_chunk",
          compactionId: "cmp-1",
          content: { type: "text", text: "summary" },
        })
      )
    ).toEqual([]);
  });

  it.each([
    ["started", "manual", "in_progress"],
    ["started", "auto", "in_progress"],
    ["completed", "manual", "completed"],
    ["completed", "auto", "completed"],
  ] as const)(
    "maps an opencode %s marker with reason %s to a %s compaction keyed by its messageId (https://github.com/Brevilabs/obsidian-copilot-private/issues/637)",
    (marker, reason, status) => {
      expect(
        acpNotificationToEvents(opencodeMarker({ status: marker, messageId: "msg-1", reason }))
      ).toEqual([
        {
          sessionId: SESSION_ID,
          update: { sessionUpdate: "compaction", id: "msg-1", status, trigger: reason },
        },
      ]);
    }
  );

  it("maps a failed marker to a failed compaction carrying the error message (https://github.com/Brevilabs/obsidian-copilot-private/issues/637)", () => {
    expect(
      acpNotificationToEvents(
        opencodeMarker({
          status: "failed",
          messageId: "msg-1",
          reason: "auto",
          error: { type: "provider.unsupported-operation", message: "Native compaction failed" },
        })
      )
    ).toEqual([
      {
        sessionId: SESSION_ID,
        update: {
          sessionUpdate: "compaction",
          id: "msg-1",
          status: "failed",
          trigger: "auto",
          error: "Native compaction failed",
        },
      },
    ]);
  });

  it("maps a failed marker that arrives with no prior start to a failed compaction (https://github.com/Brevilabs/obsidian-copilot-private/issues/637)", () => {
    const [event] = acpNotificationToEvents(
      opencodeMarker({
        status: "failed",
        messageId: "msg-9",
        reason: "auto",
        error: { type: "compaction.interrupted", message: "Compaction was interrupted" },
      })
    );

    expect(event.update).toMatchObject({
      sessionUpdate: "compaction",
      id: "msg-9",
      status: "failed",
      error: "Compaction was interrupted",
    });
  });

  it("maps a failed marker without an error message to a failed compaction without error text (https://github.com/Brevilabs/obsidian-copilot-private/issues/637)", () => {
    const [event] = acpNotificationToEvents(
      opencodeMarker({ status: "failed", messageId: "msg-1", reason: "manual" })
    );

    expect(event.update).toEqual({
      sessionUpdate: "compaction",
      id: "msg-1",
      status: "failed",
      trigger: "manual",
    });
  });

  it("maps a failed marker with error type aborted to a cancelled compaction without error text (https://github.com/Brevilabs/obsidian-copilot-private/issues/637)", () => {
    expect(
      acpNotificationToEvents(
        opencodeMarker({
          status: "failed",
          messageId: "msg-1",
          reason: "manual",
          error: { type: "aborted", message: "Compaction cancelled" },
        })
      )
    ).toEqual([
      {
        sessionId: SESSION_ID,
        update: {
          sessionUpdate: "compaction",
          id: "msg-1",
          status: "cancelled",
          trigger: "manual",
        },
      },
    ]);
  });

  it("maps a compaction.unavailable failure to a skipped compaction (https://github.com/Brevilabs/obsidian-copilot-private/issues/637)", () => {
    expect(
      acpNotificationToEvents(
        opencodeMarker({
          status: "failed",
          messageId: "msg-1",
          reason: "manual",
          error: { type: "compaction.unavailable", message: "Nothing to compact yet" },
        })
      )
    ).toEqual([
      {
        sessionId: SESSION_ID,
        update: { sessionUpdate: "compaction", id: "msg-1", status: "skipped", trigger: "manual" },
      },
    ]);
  });

  it("emits no event for a marker from a child session so subagent compaction stays out of the main trail (https://github.com/Brevilabs/obsidian-copilot-private/issues/639)", () => {
    expect(
      acpNotificationToEvents(
        opencodeMarker(
          { status: "started", messageId: "msg-1", reason: "auto" },
          { id: "ses_child", parentID: "ses_parent", depth: 1, title: "Read files" }
        )
      )
    ).toEqual([]);
  });

  it.each([
    ["an unknown status", { status: "paused", messageId: "msg-1", reason: "auto" }],
    ["no messageId", { status: "started", reason: "auto" }],
  ])(
    "emits no event for an opencode marker with %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/637)",
    (_label, marker) => {
      expect(acpNotificationToEvents(opencodeMarker(marker))).toEqual([]);
    }
  );

  it("passes a real plan notification through unchanged as a single event", () => {
    const events = acpNotificationToEvents(
      notification({
        sessionUpdate: "plan",
        entries: [{ content: "step", status: "pending", priority: "medium" }],
      })
    );
    expect(events).toHaveLength(1);
    expect(events[0].update).toEqual({
      sessionUpdate: "plan",
      entries: [{ content: "step", status: "pending", priority: "medium" }],
    });
  });

  it("maps size→contextWindow and used→usedTokens, ignoring any cost", () => {
    const fixedNow = 1_700_000_000_000;
    const nowSpy = jest.spyOn(Date, "now").mockReturnValue(fixedNow);
    try {
      const events = acpNotificationToEvents(
        notification({
          sessionUpdate: "usage_update",
          size: 200_000,
          used: 42_000,
          cost: { amount: 0.1234, currency: "USD" },
        })
      );
      expect(events).toHaveLength(1);
      expect(events[0].sessionId).toBe(SESSION_ID);
      expect(events[0].update).toEqual({
        sessionUpdate: "usage_update",
        usage: {
          usedTokens: 42_000,
          contextWindow: 200_000,
          updatedAt: fixedNow,
        },
      });
    } finally {
      nowSpy.mockRestore();
    }
  });
};

const testAcpPermissionRequestToPrompt = () => {
  function permissionRequest(metadata: unknown): RequestPermissionRequest {
    return {
      sessionId: SESSION_ID,
      toolCall: {
        toolCallId: "tool-1",
        title: "Run command",
        kind: "execute",
        status: "pending",
      },
      options: [
        {
          optionId: "opaque-option",
          name: "Allow",
          kind: "allow_always",
          _meta: metadata,
        },
      ],
    } as RequestPermissionRequest;
  }

  it("passes unchanged metadata to the presentation adapter", () => {
    const metadata = { codex: { decision: "accept" } };
    const presentPermissionOption = jest.fn((option: PermissionOption, _metadata: unknown) => ({
      ...option,
      name: "Allow Always",
    }));

    const prompt = acpPermissionRequestToPrompt(
      permissionRequest(metadata),
      presentPermissionOption
    );

    expect(presentPermissionOption).toHaveBeenCalledTimes(1);
    expect(presentPermissionOption.mock.calls[0][1]).toBe(metadata);
    expect(prompt.options).toEqual([
      {
        optionId: "opaque-option",
        name: "Allow Always",
        kind: "allow_always",
      },
    ]);
  });

  it("uses the wire option unchanged when no presentation adapter exists", () => {
    expect(acpPermissionRequestToPrompt(permissionRequest({ backend: "opaque" })).options).toEqual([
      {
        optionId: "opaque-option",
        name: "Allow",
        kind: "allow_always",
      },
    ]);
  });
};

// https://github.com/logancyang/obsidian-copilot/issues/5035
const testIsOpencodeChildUpdateNotification = () => {
  const VALID_CHILD_PARAMS = {
    rootSessionId: "ses_root",
    childSessionId: "ses_child",
    parentSessionId: "ses_root",
    depth: 1,
    title: "Read notes",
  };

  it("accepts a status frame with every required field (https://github.com/logancyang/obsidian-copilot/issues/5035)", () => {
    expect(
      isOpencodeChildUpdateNotification({
        ...VALID_CHILD_PARAMS,
        type: "status",
        status: "created",
      })
    ).toBe(true);
  });

  it("accepts an update frame carrying a projected SessionUpdate (https://github.com/logancyang/obsidian-copilot/issues/5035)", () => {
    expect(
      isOpencodeChildUpdateNotification({
        ...VALID_CHILD_PARAMS,
        type: "update",
        update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hi" } },
      })
    ).toBe(true);
  });

  it.each([
    ["params that are not an object", "ses_child"],
    ["params that are null", null],
    ["a missing root session id", { ...VALID_CHILD_PARAMS, rootSessionId: undefined }],
    ["an empty child session id", { ...VALID_CHILD_PARAMS, childSessionId: "" }],
    ["a missing parent session id", { ...VALID_CHILD_PARAMS, parentSessionId: undefined }],
    ["a non-numeric depth", { ...VALID_CHILD_PARAMS, depth: "1" }],
    ["a non-finite depth", { ...VALID_CHILD_PARAMS, depth: Number.NaN }],
    ["a non-string title", { ...VALID_CHILD_PARAMS, title: 7 }],
    ["an unknown frame type", { ...VALID_CHILD_PARAMS, type: "heartbeat" }],
    ["a status frame without a status", { ...VALID_CHILD_PARAMS, type: "status" }],
    ["an update frame without an update", { ...VALID_CHILD_PARAMS, type: "update" }],
    [
      "an update frame whose update has no kind",
      { ...VALID_CHILD_PARAMS, type: "update", update: { content: {} } },
    ],
  ])(
    "drops %s instead of routing it (https://github.com/logancyang/obsidian-copilot/issues/5035)",
    (_label, params) => {
      expect(isOpencodeChildUpdateNotification(params)).toBe(false);
    }
  );
};

// https://github.com/logancyang/obsidian-copilot/issues/5035
const testAcpUpdateToSessionUpdate = () => {
  it("normalizes an agent message chunk while preserving its content and message id (https://github.com/logancyang/obsidian-copilot/issues/5035)", () => {
    expect(
      acpUpdateToSessionUpdate(
        update({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "hi" },
          messageId: "msg-1",
        }),
        "manual"
      )
    ).toEqual({
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "hi" },
      messageId: "msg-1",
    });
  });

  it("normalizes plan entries without changing their content, priority, or status (https://github.com/logancyang/obsidian-copilot/issues/5035)", () => {
    expect(
      acpUpdateToSessionUpdate(
        update({
          sessionUpdate: "plan",
          entries: [
            { content: "Draft the haiku", priority: "high", status: "in_progress" },
            { content: "Review the draft", priority: "medium", status: "pending" },
          ],
        }),
        "manual"
      )
    ).toEqual({
      sessionUpdate: "plan",
      entries: [
        { content: "Draft the haiku", priority: "high", status: "in_progress" },
        { content: "Review the draft", priority: "medium", status: "pending" },
      ],
    });
  });

  it("drops an unknown update kind instead of turning it into another visible event (https://github.com/logancyang/obsidian-copilot/issues/5035)", () => {
    expect(
      acpUpdateToSessionUpdate(update({ sessionUpdate: "future_update" }), "manual")
    ).toBeNull();
  });
};

// https://github.com/logancyang/obsidian-copilot/issues/5035
const testOpencodeChildStatus = () => {
  it.each([
    ["created", "created"],
    ["running", "running"],
    ["completed", "completed"],
    ["failed", "failed"],
    ["interrupted", "interrupted"],
  ])(
    "maps the wire status %s onto %s (https://github.com/logancyang/obsidian-copilot/issues/5035)",
    (wire, expected) => {
      expect(opencodeChildStatus(wire)).toBe(expected);
    }
  );

  it("maps an unknown wire status onto null instead of guessing (https://github.com/logancyang/obsidian-copilot/issues/5035)", () => {
    expect(opencodeChildStatus("exploded")).toBeNull();
  });
};

// https://github.com/logancyang/obsidian-copilot/issues/5035
const testOpencodeChildEndStatus = () => {
  it("maps terminal statuses onto the task card's end statuses, an interrupted child reading stopped (https://github.com/logancyang/obsidian-copilot/issues/5035)", () => {
    expect(opencodeChildEndStatus("completed")).toBe("completed");
    expect(opencodeChildEndStatus("failed")).toBe("failed");
    expect(opencodeChildEndStatus("interrupted")).toBe("stopped");
  });

  it.each([["created"], ["running"]])(
    "leaves the non-terminal status %s without an end status (https://github.com/logancyang/obsidian-copilot/issues/5035)",
    (status) => {
      expect(opencodeChildEndStatus(status as "created")).toBeNull();
    }
  );
};

// https://github.com/logancyang/obsidian-copilot/issues/5035
const testIsFailedToolUpdate = () => {
  it.each([
    {
      label: "a literal failed status",
      update: { status: "failed" },
      expected: true,
    },
    {
      label: "a completed status carrying OpenCode error metadata",
      update: { status: "completed", rawOutput: { metadata: { error: true } } },
      expected: true,
    },
    {
      label: "a completed status whose metadata carries no error flag",
      update: { status: "completed", rawOutput: { metadata: { truncated: false } } },
      expected: false,
    },
    {
      label: "a completed status whose metadata error flag is not true",
      update: { status: "completed", rawOutput: { metadata: { error: "true" } } },
      expected: false,
    },
    {
      label: "an in-progress status carrying OpenCode error metadata",
      update: { status: "in_progress", rawOutput: { metadata: { error: true } } },
      expected: false,
    },
  ])(
    "reports $label as failed for child routing only when normalization says so (https://github.com/logancyang/obsidian-copilot/issues/5035)",
    ({ update, expected }: { update: Record<string, unknown>; expected: boolean }) => {
      expect(isFailedToolUpdate(update)).toBe(expected);
    }
  );
};

describe("wireTranslate", () => {
  describe("acpNotificationToEvents()", testAcpNotificationToEvents);
  describe("acpPermissionRequestToPrompt()", testAcpPermissionRequestToPrompt);
  describe("acpUpdateToSessionUpdate()", testAcpUpdateToSessionUpdate);
  describe("isFailedToolUpdate()", testIsFailedToolUpdate);
  describe("isOpencodeChildUpdateNotification()", testIsOpencodeChildUpdateNotification);
  describe("opencodeChildStatus()", testOpencodeChildStatus);
  describe("opencodeChildEndStatus()", testOpencodeChildEndStatus);
});
