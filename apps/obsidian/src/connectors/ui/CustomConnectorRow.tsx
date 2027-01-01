import type {
  CustomConnectorState,
  CustomConnectorStatus,
} from "@/connectors/custom/customConnectors";
import { loginFailureMessage } from "@/connectors/oauth/connectorAuth";
import {
  ConnectedStatus,
  ConnectorRow,
  RowMenu,
  WaitingConnectorRow,
} from "@/connectors/ui/ConnectorRow";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Pencil, Power, PowerOff, Trash2 } from "lucide-react";
import React from "react";

export interface CustomConnectorActions {
  onEdit: (id: string) => void;
  onTryAgain: () => void;
  onLogIn: (id: string) => void;
  onSetTurnedOff: (id: string, off: boolean) => void;
  onRemove: (id: string) => void;
  onShowTools: (id: string) => void;
}

interface CustomConnectorRowProps extends CustomConnectorActions {
  connector: CustomConnectorState;
}

export function CustomConnectorRow({
  connector: { config, status },
  onEdit,
  onTryAgain,
  onLogIn,
  onSetTurnedOff,
  onRemove,
  onShowTools,
}: CustomConnectorRowProps): React.ReactElement {
  if (status.kind === "logging-in") {
    return <WaitingConnectorRow service={config} waitingLogin={status} />;
  }
  let action: React.ReactNode = null;
  if (status.kind === "needs-login") {
    action = (
      <Button size="md" variant="secondary" onClick={() => onLogIn(config.id)}>
        Log in
      </Button>
    );
  } else if (status.kind === "login-failed") {
    action = (
      <Button size="md" variant="secondary" onClick={() => onLogIn(config.id)}>
        Try again
      </Button>
    );
  } else if (status.kind === "needs-key" || status.kind === "key-not-accepted") {
    action = (
      <Button size="md" variant="secondary" onClick={() => onEdit(config.id)}>
        Add API key
      </Button>
    );
  } else if (status.kind === "couldnt-start" || status.kind === "unreachable") {
    action = (
      <Button size="md" variant="secondary" onClick={onTryAgain}>
        Try again
      </Button>
    );
  }
  const off = status.kind === "off";

  return (
    <ConnectorRow
      service={config}
      tag="Custom"
      detail={
        status.kind === "connected" ? (
          <ConnectedStatus
            toolCount={status.tools.length}
            onShowTools={() => onShowTools(config.id)}
          />
        ) : (
          <CustomStatus status={status} name={config.name} />
        )
      }
      actions={
        <>
          {action}
          <RowMenu
            name={config.name}
            items={[
              {
                label: "Edit",
                icon: <Pencil />,
                onSelect: () => onEdit(config.id),
                opensDialog: true,
              },
              {
                label: off ? "Turn on on this device" : "Turn off on this device",
                icon: off ? <Power /> : <PowerOff />,
                onSelect: () => onSetTurnedOff(config.id, !off),
              },
              {
                label: "Remove",
                icon: <Trash2 />,
                onSelect: () => onRemove(config.id),
                opensDialog: true,
                destructive: true,
              },
            ]}
          />
        </>
      }
    />
  );
}

type UnconnectedStatus = Exclude<CustomConnectorStatus, { kind: "logging-in" | "connected" }>;

interface CustomStatusProps {
  status: UnconnectedStatus;
  name: string;
}

function CustomStatus({ status, name }: CustomStatusProps): React.ReactElement {
  const [needsAttention, text] = statusText(status, name);
  // A remote server's error can be a whole HTTP error page. https://github.com/Brevilabs/obsidian-copilot-private/issues/862
  return (
    <span className={cn("tw-block tw-truncate", needsAttention && "tw-text-error")}>{text}</span>
  );
}

function statusText(
  status: UnconnectedStatus,
  name: string
): [needsAttention: boolean, text: string] {
  switch (status.kind) {
    case "starting":
      return [false, "Starting…"];
    case "idle":
      return [false, "Starts in your next chat"];
    case "couldnt-start":
      return [true, `Couldn't start · ${status.reason}`];
    case "unreachable":
      return [false, `Couldn't reach · ${status.reason}`];
    case "key-not-accepted":
      return [true, "Key not accepted"];
    case "needs-key":
      return [true, "Add API key on this device"];
    case "needs-login":
      return [true, "Needs login"];
    case "login-failed":
      return [true, loginFailureMessage(status.reason, name)];
    case "off":
      return [false, "Off on this device"];
  }
}
