import {
  type AddProjectRemoteSource,
  type AddProjectRemoteSourceReadiness,
  type OfferedSourceControlProviders,
  addProjectRemoteSourceLabel,
  addProjectRemoteSourcePathHint,
  sortAddProjectProviderSources,
  type NewProjectPublishTarget,
} from "@t3tools/client-runtime/operations/projects";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import type { EnvironmentId, SourceControlProviderKind } from "@t3tools/contracts";
import { FolderGit2Icon, FolderOpenIcon, KeyboardIcon, LinkIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { T, useGT, useMessages } from "gt-react";

import { sourceControlIcon } from "~/sourceControlPresentation";
import {
  ADDON_ICON_CLASS,
  ITEM_ICON_CLASS,
  type CommandPaletteActionItem,
  type CommandPaletteSubmenuItem,
  type CommandPaletteView,
} from "./CommandPalette.logic";
import { CommandPaletteTitleIcon } from "./CommandPaletteResults";
import { Button } from "./ui/button";
import { Kbd, KbdGroup } from "./ui/kbd";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "./ui/select";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";

export function remoteProjectSourceIcon(
  source: AddProjectRemoteSource,
  className: string,
): ReactNode {
  if (source === "url") return <LinkIcon className={className} />;
  const Icon = sourceControlIcon(sourceControlClients.get(source));
  return <Icon className={className} />;
}

export function sourceControlHostIcon(
  definition: NewProjectPublishTarget["definition"],
  className: string,
): ReactNode {
  const Icon = sourceControlIcon(definition);
  return <Icon className={className} />;
}

/** The input's trailing submit button for the add-project, clone, and new-project flows. */
export function CommandPaletteSubmitButton(props: {
  readonly id: string;
  readonly label: ReactNode;
  readonly shortcutLabel: string;
  readonly ariaLabel: string;
  readonly tooltip: ReactNode;
  readonly disabled: boolean;
  readonly onSubmit: () => void;
}) {
  return (
    <SharedTooltipTrigger
      render={
        <Button
          id={props.id}
          variant="outline"
          size="xs"
          className="absolute inset-e-2.5 top-1/2 -translate-y-1/2"
          aria-label={props.ariaLabel}
          disabled={props.disabled}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={props.onSubmit}
        />
      }
      label={props.tooltip}
    >
      <span>{props.label}</span>
      <KbdGroup className="pointer-events-none -me-0.5">
        <Kbd>{props.shortcutLabel}</Kbd>
      </KbdGroup>
    </SharedTooltipTrigger>
  );
}

/**
 * Picks which host a new project publishes to. The row it sits in toggles on click, so the
 * picker keeps its clicks to itself. The row also cancels pointerdown to keep focus in the
 * input, which drops the mousedown Select opens on, so the picker opens on click instead.
 */
export function NewProjectPublishHostPicker(props: {
  readonly disabled: boolean;
  readonly targets: ReadonlyArray<NewProjectPublishTarget>;
  readonly value: SourceControlProviderKind;
  readonly onValueChange: (kind: SourceControlProviderKind) => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  return (
    <span
      className="flex"
      onClick={(event) => {
        event.stopPropagation();
        // React bubbles the popup's clicks here through its portal; only the
        // trigger opens the picker.
        if (!event.currentTarget.contains(event.target as Node)) return;
        if (!props.disabled) setOpen(true);
      }}
    >
      <Select
        disabled={props.disabled}
        open={open}
        onOpenChange={setOpen}
        value={props.value}
        onValueChange={(kind) => {
          if (kind !== null) props.onValueChange(kind);
        }}
      >
        <SelectTrigger size="xs" variant="ghost" aria-label={gt("Host for the new repository")}>
          <SelectValue>
            {(kind: SourceControlProviderKind) => sourceControlClients.get(kind).label}
          </SelectValue>
        </SelectTrigger>
        <SelectPopup align="end" alignItemWithTrigger={false}>
          {props.targets.map((target) => (
            <SelectItem key={target.definition.kind} hideIndicator value={target.definition.kind}>
              <span className="inline-flex items-center gap-1.5">
                {sourceControlHostIcon(target.definition, "size-3.5")}
                {target.definition.label}
              </span>
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </span>
  );
}

export function NewProjectSummary(props: {
  readonly name: string;
  readonly pathPreview: string;
  readonly onChangeLocation: (() => void) | undefined;
  readonly disabled: boolean;
  readonly projectsRoot: string | null;
  readonly environmentLabel: string | null;
}) {
  const gt = useGT();
  const environment = props.environmentLabel;
  return (
    <div className="p-2 pb-0">
      <div className="flex min-h-8 items-center gap-2 rounded-sm px-2 py-1.5">
        <CommandPaletteTitleIcon>
          <FolderGit2Icon className={ITEM_ICON_CLASS} />
        </CommandPaletteTitleIcon>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-foreground text-sm">
            {props.name.length > 0 ? props.name : gt("New project")}
          </span>
          <span className="whitespace-normal break-all text-muted-foreground/85 text-xs">
            {props.name.length > 0
              ? environment === null
                ? gt("Creates {path}", { path: props.pathPreview })
                : gt("Creates {path} on {environment}", { path: props.pathPreview, environment })
              : environment === null
                ? gt("Goes in {root}", { root: String(props.projectsRoot) })
                : gt("Goes in {root} on {environment}", {
                    root: String(props.projectsRoot),
                    environment,
                  })}
          </span>
        </span>
        {props.onChangeLocation ? (
          <Button
            variant="outline"
            size="xs"
            disabled={props.disabled}
            onClick={props.onChangeLocation}
          >
            {gt("Change location")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function RemoteRepositorySummary(props: {
  readonly source: AddProjectRemoteSource;
  readonly title: string;
  readonly description: string;
}) {
  return (
    <div className="shrink-0 p-2 pb-0">
      <div className="px-2 py-1.5 font-medium text-muted-foreground text-xs">
        <T>Repository</T>
      </div>
      <div className="flex min-h-8 items-center gap-2 rounded-sm px-2 py-1.5">
        <CommandPaletteTitleIcon>
          {remoteProjectSourceIcon(props.source, ITEM_ICON_CLASS)}
        </CommandPaletteTitleIcon>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-foreground text-sm">{props.title}</span>
          <span className="truncate text-muted-foreground/85 text-xs">{props.description}</span>
        </span>
      </div>
    </div>
  );
}

export function useProjectSourceGroups({
  nativePickerEnvironment,
  handleOpenProjectFromFileManager,
  startAddProjectBrowse,
  startNewProject,
  startAddProjectClone,
  openSourceControlSettings,
  offeredProvidersFor,
  canCreateNew,
}: {
  nativePickerEnvironment: EnvironmentId | null;
  handleOpenProjectFromFileManager: () => Promise<void>;
  startAddProjectBrowse: (environmentId: EnvironmentId) => Promise<void>;
  startNewProject: (environmentId: EnvironmentId) => void;
  startAddProjectClone: (environmentId: EnvironmentId, source: AddProjectRemoteSource) => void;
  openSourceControlSettings: () => void;
  offeredProvidersFor: (environmentId: EnvironmentId) => OfferedSourceControlProviders | undefined;
  canCreateNew: (environmentId: EnvironmentId) => boolean;
}) {
  const gt = useGT();
  const messages = useMessages();
  const buildCloneSourceGroup = (
    environmentId: EnvironmentId,
    readinessBySource: AddProjectRemoteSourceReadiness,
  ) => {
    const sourceItems: CommandPaletteActionItem[] = [];
    const orderedSources: ReadonlyArray<AddProjectRemoteSource> = [
      "url",
      ...sortAddProjectProviderSources(readinessBySource, offeredProvidersFor(environmentId)),
    ];

    for (const source of orderedSources) {
      const label = addProjectRemoteSourceLabel(source, messages);
      const title = source === "url" ? gt("Git URL") : gt("{source} repository", { source: label });
      const description =
        source === "url"
          ? gt("Clone from a remote URL")
          : gt("Clone {source} {hint}", {
              source: label,
              hint: addProjectRemoteSourcePathHint(source, messages),
            });
      const readiness = readinessBySource(source);
      const disabledHint = readiness.hint;

      const titleTrailingContent = readiness.ready ? undefined : (
        <span className="ml-auto">
          <SharedTooltipTrigger
            render={
              <Button variant="warning-outline" size="micro" onClick={openSourceControlSettings}>
                <T>Setup Required</T>
              </Button>
            }
            label={
              disabledHint ??
              gt("Open Settings -> Source control & issues to configure this provider.")
            }
            side="left"
            align="end"
          />
        </span>
      );

      const value = `action:add-project:${environmentId}:${source}`;
      sourceItems.push({
        kind: "action",
        value: readiness.ready ? value : `${value}:not-ready`,
        searchTerms: [
          "clone",
          "remote",
          "repository",
          "repo",
          "git",
          label,
          ...(readiness.ready ? [] : ["setup required"]),
        ],
        title,
        description,
        disabled: !readiness.ready,
        icon: remoteProjectSourceIcon(source, ITEM_ICON_CLASS),
        ...(titleTrailingContent ? { titleTrailingContent } : {}),
        keepOpen: true,
        run: async () => {
          if (readiness.ready) startAddProjectClone(environmentId, source);
        },
      });
    }

    return {
      value: `clone-sources:${environmentId}`,
      label: gt("Sources"),
      items: sourceItems,
      description: orderedSources
        .map((source) => addProjectRemoteSourceLabel(source, messages))
        .join(" · "),
    };
  };

  const buildAddProjectSourceGroups = (
    environmentId: EnvironmentId,
    readinessBySource: AddProjectRemoteSourceReadiness,
  ): CommandPaletteView["groups"] => {
    const useNativePicker = nativePickerEnvironment === environmentId;
    const sourceItems: Array<CommandPaletteActionItem | CommandPaletteSubmenuItem> = [
      {
        kind: "action",
        value: `action:add-project:${environmentId}:local`,
        searchTerms: ["local", "folder", "directory", "browse"],
        title: useNativePicker ? gt("Open local folder") : gt("Local folder"),
        description: gt("Browse a folder on disk"),
        icon: <FolderOpenIcon className={ITEM_ICON_CLASS} />,
        keepOpen: true,
        run: async () => {
          if (useNativePicker) await handleOpenProjectFromFileManager();
          else await startAddProjectBrowse(environmentId);
        },
      },
    ];

    if (canCreateNew(environmentId)) {
      sourceItems.push({
        kind: "action",
        value: `action:add-project:${environmentId}:new`,
        searchTerms: ["new project", "create", "empty", "repository", "git init"],
        title: gt("New project"),
        description: gt("Start a new Git repository from a name"),
        icon: <FolderGit2Icon className={ITEM_ICON_CLASS} />,
        keepOpen: true,
        run: async () => {
          startNewProject(environmentId);
        },
      });
    }

    const remoteGroup = buildCloneSourceGroup(environmentId, readinessBySource);
    if (useNativePicker) {
      sourceItems.push(
        {
          kind: "submenu",
          value: `action:add-project:${environmentId}:clone`,
          title: gt("Clone repository"),
          searchTerms: ["clone", "remote", "git", "github", "gitlab", "url"],
          description: remoteGroup.description,
          icon: <LinkIcon className={ITEM_ICON_CLASS} />,
          addonIcon: <LinkIcon className={ADDON_ICON_CLASS} />,
          groups: [remoteGroup],
        },
        {
          kind: "action",
          value: `action:add-project:${environmentId}:path`,
          title: gt("Enter path manually"),
          searchTerms: ["path", "folder", "directory", "browse"],
          icon: <KeyboardIcon className={ITEM_ICON_CLASS} />,
          keepOpen: true,
          run: () => startAddProjectBrowse(environmentId),
        },
      );
    } else {
      sourceItems.push(...remoteGroup.items);
    }
    return [{ value: `sources:${environmentId}`, label: gt("Sources"), items: sourceItems }];
  };

  return { buildCloneSourceGroup, buildAddProjectSourceGroups };
}

export function ProjectPickerFeedback({
  pickerError,
  adding,
  retry,
}: {
  pickerError: string | null;
  adding: boolean;
  retry: () => void;
}) {
  const gt = useGT();
  return (
    <>
      {pickerError !== null ? (
        <div role="alert" className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
          <div className="min-w-0">
            <div>{gt("Could not open the folder picker.")}</div>
            {pickerError ? (
              <div className="mt-1 max-h-20 overflow-y-auto break-words text-xs text-muted-foreground">
                {pickerError}
              </div>
            ) : null}
          </div>
          <Button variant="outline" size="xs" onClick={retry}>
            {gt("Retry")}
          </Button>
        </div>
      ) : null}
      {adding ? (
        <div role="status" className="px-4 py-2 text-sm text-muted-foreground">
          {gt("Adding…")}
        </div>
      ) : null}
    </>
  );
}
