import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentConnectionSummary } from "@t3tools/client-runtime/state/presentation";
import {
  groupThreadsByEnvironment,
  groupThreadsByProject,
} from "@t3tools/client-runtime/state/thread-tree";
import type { EnvironmentId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import {
  scopeSidebarProjectSnapshotToEnvironment,
  type SidebarProjectSnapshot,
} from "../../sidebarProjectGrouping";
import { useEnvironmentSummaries, usePrimaryEnvironmentId } from "../../state/environments";
import { resolveProjectExpanded, useUiStateStore } from "../../uiStateStore";
import { sidebarFolderExpansionKeys } from "../Sidebar.logic";
import { sidebarFolderRowId } from "./SidebarProjectFolderHeader";

const FOLDER_PREVIEW_COUNT = 6;
const FOLDER_PAGE_SIZE = 25;
const NO_ENVIRONMENT_IDS: readonly string[] = [];
const COLLAPSED_ENVIRONMENTS_KEY = "t3code:sidebar:collapsed-environments";
const CollapsedEnvironmentIds = Schema.Array(Schema.String);

interface FolderIdentity {
  readonly key: string;
  readonly rowId: string;
  readonly parentRowId: string | undefined;
  readonly expansionKeys: readonly string[];
  readonly environmentId: EnvironmentId | null;
  readonly targetGroup: SidebarProjectSnapshot;
}

export interface SidebarProjectFolder extends FolderIdentity {
  readonly group: SidebarProjectSnapshot;
  readonly collapsed: boolean;
  readonly threads: readonly EnvironmentThreadShell[];
  readonly hiddenThreads: readonly EnvironmentThreadShell[];
  readonly canShowLess: boolean;
  readonly nextPageCount: number;
}

export interface SidebarFolderEnvironment {
  readonly environment: EnvironmentConnectionSummary;
  readonly rowId: string;
  readonly collapsed: boolean;
  readonly activeCount: number;
  readonly folders: readonly SidebarProjectFolder[];
}

type RawFolder = {
  readonly group: SidebarProjectSnapshot;
  readonly threads: readonly EnvironmentThreadShell[];
};

function sidebarEnvironmentRowId(environmentId: EnvironmentId) {
  return `environment:${environmentId}`;
}

function flatFolderIdentity(group: SidebarProjectSnapshot): FolderIdentity {
  return {
    key: group.projectKey,
    rowId: sidebarFolderRowId(group.projectKey),
    parentRowId: undefined,
    expansionKeys: sidebarFolderExpansionKeys(group),
    environmentId: null,
    targetGroup: group,
  };
}

// Open state is keyed per environment, so one machine's folder closes alone.
function environmentFolderIdentity(
  group: SidebarProjectSnapshot,
  environmentId: EnvironmentId,
): FolderIdentity {
  const key = `${environmentId}|${group.projectKey}`;
  return {
    key,
    rowId: sidebarFolderRowId(key),
    parentRowId: sidebarEnvironmentRowId(environmentId),
    expansionKeys: [key],
    environmentId,
    targetGroup: scopeSidebarProjectSnapshotToEnvironment(group, environmentId),
  };
}

// A closed folder previews nothing; either way the open thread stays listed.
function presentSidebarProjectFolder(
  folder: RawFolder,
  identity: FolderIdentity,
  state: {
    readonly collapsed: boolean;
    readonly additionalCount: number;
    readonly routeRowThreadKey: string | null;
  },
): SidebarProjectFolder {
  const { collapsed, routeRowThreadKey } = state;
  const previewCount = collapsed ? 0 : FOLDER_PREVIEW_COUNT;
  const threads = folder.threads.slice(0, previewCount);
  const hiddenThreads: EnvironmentThreadShell[] = [];
  // The open thread is always listed in its original position. It doesn't consume
  // a page slot, even when a new page reaches it.
  let added = 0;
  for (let i = previewCount; i < folder.threads.length; i++) {
    const thread = folder.threads[i]!;
    if (
      routeRowThreadKey !== null &&
      scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)) === routeRowThreadKey
    ) {
      threads.push(thread);
    } else if (!collapsed && added < state.additionalCount) {
      threads.push(thread);
      added++;
    } else {
      hiddenThreads.push(thread);
    }
  }
  return {
    ...identity,
    group: folder.group,
    collapsed,
    threads,
    hiddenThreads,
    nextPageCount: collapsed ? 0 : Math.min(FOLDER_PAGE_SIZE, hiddenThreads.length),
    canShowLess: added > 0,
  };
}

function useFolderPresenter(routeRowThreadKey: string | null) {
  // Shared with the old per-project sidebar, so folders keep their open state.
  const projectExpandedById = useUiStateStore((store) => store.projectExpandedById);
  const setProjectExpanded = useUiStateStore((store) => store.setProjectExpanded);
  const [additionalCounts, setAdditionalCounts] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  return {
    present: (folder: RawFolder, identity: FolderIdentity, environmentCollapsed = false) =>
      presentSidebarProjectFolder(folder, identity, {
        collapsed:
          environmentCollapsed ||
          !resolveProjectExpanded(projectExpandedById, identity.expansionKeys),
        additionalCount: additionalCounts.get(identity.key) ?? 0,
        routeRowThreadKey,
      }),
    setExpanded: (folders: readonly SidebarProjectFolder[], expanded: boolean) => {
      setProjectExpanded(
        folders.flatMap((folder) => folder.expansionKeys),
        expanded,
      );
      if (!expanded && additionalCounts.size > 0) {
        setAdditionalCounts((current) => {
          const next = new Map(current);
          for (const folder of folders) next.delete(folder.key);
          return next;
        });
      }
    },
    changePage: (key: string, count: number) =>
      setAdditionalCounts((current) => {
        const next = new Map(current);
        if (count === 0) next.delete(key);
        else next.set(key, (current.get(key) ?? 0) + count);
        return next;
      }),
  };
}

// A closed environment keeps only the folder holding the open thread.
function presentEnvironments(
  tree: ReadonlyArray<{
    readonly environment: EnvironmentConnectionSummary;
    readonly folders: readonly RawFolder[];
  }>,
  collapsedEnvironmentIds: readonly string[],
  present: ReturnType<typeof useFolderPresenter>["present"],
): SidebarFolderEnvironment[] {
  return tree.map(({ environment, folders }) => {
    const collapsed = collapsedEnvironmentIds.includes(environment.environmentId);
    const presented = folders.map((folder) =>
      present(
        folder,
        environmentFolderIdentity(folder.group, environment.environmentId),
        collapsed,
      ),
    );
    return {
      environment,
      rowId: sidebarEnvironmentRowId(environment.environmentId),
      collapsed,
      activeCount: folders.reduce((count, folder) => count + folder.threads.length, 0),
      folders: collapsed ? presented.filter((folder) => folder.threads.length > 0) : presented,
    };
  });
}

function useCollapsedEnvironments() {
  const [collapsedEnvironmentIds, setCollapsedEnvironmentIds] = useLocalStorage(
    COLLAPSED_ENVIRONMENTS_KEY,
    NO_ENVIRONMENT_IDS,
    CollapsedEnvironmentIds,
  );
  return {
    collapsedEnvironmentIds,
    toggleEnvironment: (environmentId: EnvironmentId) =>
      setCollapsedEnvironmentIds((current) =>
        current.includes(environmentId)
          ? current.filter((id) => id !== environmentId)
          : [...current, environmentId],
      ),
  };
}

export function useSidebarProjectFolders(input: {
  readonly folderGroups: readonly SidebarProjectSnapshot[] | null;
  readonly activeThreads: readonly EnvironmentThreadShell[];
  readonly keepEmpty: (group: SidebarProjectSnapshot) => boolean;
  readonly keepEmptyEnvironments: boolean;
  readonly routeRowThreadKey: string | null;
}) {
  const { folderGroups, activeThreads, keepEmpty } = input;
  const environments = useEnvironmentSummaries();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const { collapsedEnvironmentIds, toggleEnvironment } = useCollapsedEnvironments();
  const folders = useFolderPresenter(input.routeRowThreadKey);
  const tree =
    folderGroups === null
      ? null
      : groupThreadsByEnvironment({
          environments,
          primaryEnvironmentId,
          groups: folderGroups,
          threads: activeThreads,
          keepEmpty,
          keepEmptyEnvironments: input.keepEmptyEnvironments,
        });
  const projectFolderEnvironments =
    tree === null || tree.length < 2
      ? null
      : presentEnvironments(tree, collapsedEnvironmentIds, folders.present);
  return {
    projectFolders:
      folderGroups === null
        ? null
        : (projectFolderEnvironments?.flatMap((environment) => environment.folders) ??
          groupThreadsByProject(folderGroups, activeThreads, keepEmpty).map((folder) =>
            folders.present(folder, flatFolderIdentity(folder.group)),
          )),
    projectFolderEnvironments,
    toggleEnvironment,
    // A folder left under a closed environment holds the open thread; opening it opens the environment.
    toggleProjectFolder: (folder: SidebarProjectFolder) =>
      folder.environmentId !== null && collapsedEnvironmentIds.includes(folder.environmentId)
        ? toggleEnvironment(folder.environmentId)
        : folders.setExpanded([folder], folder.collapsed),
    setProjectFoldersExpanded: folders.setExpanded,
    changeProjectFolderPage: folders.changePage,
  };
}
