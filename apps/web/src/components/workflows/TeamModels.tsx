import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ProjectId, TeamReviewInput } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { useEnvironmentSettings } from "../../hooks/useSettings";
import { getCustomModelOptionsByInstance } from "../../modelSelection";
import { providerInstanceEntriesFor } from "../../providerInstances";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../../state/server";
import { ProviderModelPicker } from "../chat/ProviderModelPicker";
import { Button } from "../ui/button";

export type TeamModels = Pick<TeamReviewInput, "reviewer" | "tester" | "implementer">;

export function TeamModelFields({
  environmentId,
  project,
  defaultModel,
  busy,
  models,
  change,
}: {
  environmentId: EnvironmentId;
  project: ProjectId;
  defaultModel: TeamModels["reviewer"] | null;
  busy: boolean;
  models: TeamModels;
  change: (models: TeamModels) => void;
}) {
  const gt = useGT();
  const settings = useEnvironmentSettings(environmentId);
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS;
  const entries = providerInstanceEntriesFor(providers, settings, project);
  const options = getCustomModelOptionsByInstance(settings, providers);
  const roles = {
    reviewer: gt("Code review"),
    tester: gt("Test coverage"),
    implementer: gt("Apply fixes"),
  };
  const fallback = entries.find((entry) => entry.enabled)?.instanceId;
  return (
    <div className="grid gap-2 rounded-lg border bg-muted/20 p-3">
      {(Object.keys(roles) as (keyof TeamModels)[]).map((role) => {
        const model = models[role] ?? defaultModel;
        const active = model?.instanceId ?? fallback;
        return (
          <div key={role} className="flex min-w-0 items-center justify-between gap-2">
            <span className="shrink-0 text-xs">{roles[role]}</span>
            {active ? (
              <ProviderModelPicker
                environmentId={environmentId}
                activeInstanceId={active}
                triggerAriaLabel={roles[role]}
                model={model?.model ?? ""}
                lockedProvider={null}
                instanceEntries={entries}
                modelOptionsByInstance={options}
                isComposerOwned={false}
                disabled={busy}
                onInstanceModelChange={(instanceId, name) => {
                  const next = { instanceId, model: name };
                  change(
                    !defaultModel && !models.reviewer
                      ? { reviewer: next, tester: next, implementer: next }
                      : { ...models, [role]: next },
                  );
                }}
              />
            ) : (
              <span className="text-xs text-muted-foreground">{gt("No models available")}</span>
            )}
          </div>
        );
      })}
      {models.reviewer || models.tester || models.implementer ? (
        <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => change({})}>
          {gt("Reset models")}
        </Button>
      ) : null}
    </div>
  );
}
