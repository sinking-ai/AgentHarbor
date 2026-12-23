import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";
import { UsersIcon } from "lucide-react";
import { useState } from "react";

import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";

export function EnableTeamMode({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const m = useMessages();
  const allowed = useAtomValue(serverEnvironment.updateSettings.permissionAtom(environmentId));
  const update = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enable = async () => {
    setBusy(true);
    setError(null);
    const result = await update({ environmentId, input: { patch: { workflowsEnabled: true } } });
    setBusy(false);
    if (result._tag === "Success") return;
    setError(
      (isAtomCommandInterrupted(result)
        ? null
        : thrownErrorMessage(squashAtomCommandFailure(result), m)) ??
        gt("Could not turn on team mode. Try again."),
    );
  };
  return (
    <div className="grid min-w-0 justify-items-start gap-3">
      <p>
        {gt(
          "Two agents review your code and tests side by side. You read both reports, then decide whether a third agent makes the fixes.",
        )}
      </p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {gt(
          "This turns on Workflows for this host, so workflows already set up on it can run too. You can turn it off in Settings → Labs.",
        )}
      </p>
      {error ? (
        <p role="alert" className="text-destructive-foreground">
          {error}
        </p>
      ) : null}
      {allowed ? (
        <Button size="sm" disabled={busy} onClick={() => void enable()}>
          <UsersIcon />
          {busy ? gt("Turning on…") : gt("Turn on team mode")}
        </Button>
      ) : (
        <p>{gt("You need permission to change this host's settings.")}</p>
      )}
    </div>
  );
}
