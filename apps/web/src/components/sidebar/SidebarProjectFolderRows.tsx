import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ContextMenuSource, EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import {
  ChevronDownIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ChevronsUpIcon,
  FolderPlusIcon,
  SquarePenIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { useScratchProject } from "../../hooks/useScratchProject";
import { useSidebarMobile } from "../ui/sidebar";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { REVEAL_ROW_CLASS_NAME } from "./SidebarListMarkers";
import { SidebarEnvironmentHeader } from "./SidebarEnvironmentHeader";
import { SidebarProjectFolderHeader } from "./SidebarProjectFolderHeader";
import type { SidebarFolderEnvironment, SidebarProjectFolder } from "./useSidebarProjectFolders";

const startActionClass =
  "flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-(--control-radius) px-(--sidebar-row-content-inset) text-sm font-medium text-sidebar-foreground/90 hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

export function SidebarAddProject({ onAdd }: { onAdd: () => void }) {
  const gt = useGT();
  return (
    <li className="list-none">
      <button
        type="button"
        className={startActionClass}
        data-sidebar-row="add-project"
        onClick={onAdd}
      >
        <FolderPlusIcon aria-hidden className="size-4 shrink-0 text-sidebar-muted-foreground" />
        <span className="min-w-0 truncate">{gt("Add project")}</span>
      </button>
    </li>
  );
}

export function SidebarStartWithoutProject({ empty }: { empty: boolean }) {
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const target = scratchEnvironmentId(null);
  if (target === null) return null;
  return (
    <li className="mt-1 list-none">
      <button
        type="button"
        data-sidebar-row="start-without-project"
        aria-label={gt("New thread without a project")}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
          void startScratchThread(target);
        }}
        className={cn(
          startActionClass,
          !empty && "h-8 text-xs text-sidebar-muted-foreground hover:text-sidebar-foreground",
        )}
      >
        <SquarePenIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-sidebar-muted-foreground",
            !empty && "order-last ml-auto",
          )}
        />
        <span className="min-w-0 truncate">
          {empty ? gt("New thread without a project") : gt("No project")}
        </span>
      </button>
    </li>
  );
}

function ProjectsHeading({
  onAdd,
  projects,
  onSetExpanded,
}: {
  onAdd: (() => void) | undefined;
  projects: readonly SidebarProjectFolder[];
  onSetExpanded: FolderRowsInput["onSetExpanded"];
}) {
  const gt = useGT();
  const collapse = projects.some((folder) => !folder.collapsed);
  return (
    <li className="mt-3 isolate flex h-7 list-none items-center pointer-coarse:h-12 ps-(--sidebar-row-content-inset) pe-1 text-xs font-medium text-sidebar-muted-foreground">
      <h3 className="min-w-0 flex-1 truncate">{gt("Projects")}</h3>
      {projects.length > 1 && (
        <SidebarHeaderIconButton
          className="pointer-coarse:size-11"
          label={collapse ? gt("Collapse all folders") : gt("Expand all folders")}
          onClick={() => onSetExpanded(projects, !collapse)}
        >
          {collapse ? <ChevronsDownUpIcon aria-hidden /> : <ChevronsUpDownIcon aria-hidden />}
        </SidebarHeaderIconButton>
      )}
      {onAdd && (
        <SidebarHeaderIconButton
          className="pointer-coarse:size-11"
          label={gt("Add project")}
          onClick={onAdd}
        >
          <FolderPlusIcon aria-hidden />
        </SidebarHeaderIconButton>
      )}
    </li>
  );
}

function SidebarFolderShowMoreRow({
  folder,
  onChangePage,
}: {
  folder: SidebarProjectFolder;
  onChangePage: FolderRowsInput["onChangePage"];
}) {
  const gt = useGT();
  const { rowId, key, nextPageCount } = folder;
  const row = `${rowId}:more`;
  return (
    <li className="isolate flex list-none items-center pe-1 pointer-coarse:min-h-12">
      <button
        type="button"
        data-sidebar-row={row}
        data-sidebar-parent={rowId}
        onClick={() => onChangePage(key, nextPageCount)}
        className={cn(REVEAL_ROW_CLASS_NAME, "min-w-0 flex-1")}
      >
        <ChevronDownIcon
          aria-hidden
          className={cn("size-4 shrink-0", !nextPageCount && "rotate-180")}
        />
        <span className="truncate">
          {nextPageCount
            ? gt("{count, plural, one {Show {count} more} other {Show {count} more}}", {
                count: nextPageCount,
              })
            : gt("Show less")}
        </span>
        {nextPageCount > 0 && (
          <span aria-hidden className="ms-auto shrink-0 text-xs tabular-nums" dir="ltr">
            {folder.threads.length} / {folder.threads.length + folder.hiddenThreads.length}
          </span>
        )}
      </button>
      {folder.canShowLess && nextPageCount > 0 && (
        <SidebarHeaderIconButton
          className="pointer-coarse:size-11"
          data-sidebar-action-for={row}
          label={gt("Show less")}
          onClick={() => onChangePage(key, 0)}
        >
          <ChevronsUpIcon aria-hidden />
        </SidebarHeaderIconButton>
      )}
    </li>
  );
}

type FolderRowsInput = {
  readonly folders: readonly SidebarProjectFolder[];
  readonly environments: readonly SidebarFolderEnvironment[] | null;
  readonly renderThreadRow: (thread: EnvironmentThreadShell, folderRow: string) => ReactNode;
  readonly onAddProject: (() => void) | undefined;
  readonly onToggleEnvironment: (environmentId: EnvironmentId) => void;
  readonly onToggle: (folder: SidebarProjectFolder) => void;
  readonly onSetExpanded: (folders: readonly SidebarProjectFolder[], expanded: boolean) => void;
  readonly onChangePage: (folderKey: string, count: number) => void;
  readonly onNewThread: (group: SidebarProjectSnapshot) => void;
  readonly onContextMenu: (
    folder: SidebarProjectFolder,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
};

function folderRows(folder: SidebarProjectFolder, input: FolderRowsInput): ReactNode[] {
  return [
    <SidebarProjectFolderHeader
      key={`project-folder:${folder.key}`}
      group={folder.targetGroup}
      threadCount={folder.threads.length + folder.hiddenThreads.length}
      rowId={folder.rowId}
      parentRowId={folder.parentRowId}
      collapsed={folder.collapsed}
      hiddenThreads={folder.hiddenThreads}
      onToggle={() => input.onToggle(folder)}
      onNewThread={() => input.onNewThread(folder.targetGroup)}
      onContextMenu={(position, source) => input.onContextMenu(folder, position, source)}
    />,
    ...folder.threads.map((thread) => input.renderThreadRow(thread, folder.rowId)),
    ...(folder.nextPageCount > 0 || folder.canShowLess
      ? [
          <SidebarFolderShowMoreRow
            key={`project-folder-more:${folder.key}`}
            folder={folder}
            onChangePage={input.onChangePage}
          />,
        ]
      : []),
  ];
}

// Rows stay siblings of the list's other rows, so a thread moving between a folder
// and a shelf keeps its element.
export function sidebarProjectFolderRows(input: FolderRowsInput): ReactNode[] {
  const rows = (folders: readonly SidebarProjectFolder[]) => {
    const projects = input.onAddProject ? folders.filter((folder) => !folder.group.isScratch) : [];
    return folders.flatMap((folder) => {
      const items = folderRows(folder, input);
      if (folder === projects[0]) {
        items.unshift(
          <ProjectsHeading
            key={`projects:${folder.parentRowId ?? "local"}`}
            projects={projects}
            onSetExpanded={input.onSetExpanded}
            onAdd={input.environments === null ? input.onAddProject : undefined}
          />,
        );
      }
      return items;
    });
  };
  if (input.environments === null) return rows(input.folders);
  return input.environments.flatMap((environment) => [
    <SidebarEnvironmentHeader
      key={environment.rowId}
      environment={environment.environment}
      rowId={environment.rowId}
      collapsed={environment.collapsed}
      activeCount={environment.activeCount}
      onToggle={input.onToggleEnvironment}
    />,
    ...rows(environment.folders),
  ]);
}
