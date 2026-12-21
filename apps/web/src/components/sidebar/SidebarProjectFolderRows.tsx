import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ContextMenuSource, EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { ChevronDownIcon, FolderPlusIcon, SquarePenIcon } from "lucide-react";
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

function ProjectsHeading({ onAdd }: { onAdd: (() => void) | undefined }) {
  const gt = useGT();
  return (
    <li className="mt-3 flex h-7 list-none items-center justify-between ps-(--sidebar-row-content-inset) pe-1 text-xs font-medium text-sidebar-muted-foreground">
      <h3>{gt("Projects")}</h3>
      {onAdd && (
        <SidebarHeaderIconButton label={gt("Add project")} onClick={onAdd}>
          <FolderPlusIcon aria-hidden />
        </SidebarHeaderIconButton>
      )}
    </li>
  );
}

function SidebarFolderShowMoreRow(props: {
  folderRow: string;
  hiddenCount: number;
  showMore: boolean;
  onClick: () => void;
}) {
  const gt = useGT();
  return (
    <li className="list-none">
      <button
        type="button"
        data-sidebar-row={`${props.folderRow}:more`}
        data-sidebar-parent={props.folderRow}
        onClick={props.onClick}
        className={REVEAL_ROW_CLASS_NAME}
      >
        <ChevronDownIcon
          aria-hidden
          className={cn("size-4 shrink-0", !props.showMore && "rotate-180")}
        />
        {props.showMore
          ? gt("{count, plural, one {Show {count} more} other {Show {count} more}}", {
              count: props.hiddenCount,
            })
          : gt("Show less")}
      </button>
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
  readonly onToggleShowAll: (folderKey: string) => void;
  readonly onNewThread: (group: SidebarProjectSnapshot) => void;
  readonly onContextMenu: (
    folder: SidebarProjectFolder,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
};

function folderRows(folder: SidebarProjectFolder, input: FolderRowsInput): ReactNode[] {
  const showMore = !folder.collapsed && folder.hiddenThreads.length > 0;
  return [
    <SidebarProjectFolderHeader
      key={`project-folder:${folder.key}`}
      group={folder.group}
      rowId={folder.rowId}
      parentRowId={folder.parentRowId}
      collapsed={folder.collapsed}
      hiddenThreads={folder.hiddenThreads}
      onToggle={() => input.onToggle(folder)}
      onNewThread={() => input.onNewThread(folder.targetGroup)}
      onContextMenu={(position, source) => input.onContextMenu(folder, position, source)}
    />,
    ...folder.threads.map((thread) => input.renderThreadRow(thread, folder.rowId)),
    ...(showMore || folder.canShowLess
      ? [
          <SidebarFolderShowMoreRow
            key={`project-folder-more:${folder.key}`}
            folderRow={folder.rowId}
            hiddenCount={folder.hiddenThreads.length}
            showMore={showMore}
            onClick={() => input.onToggleShowAll(folder.key)}
          />,
        ]
      : []),
  ];
}

// Rows stay siblings of the list's other rows, so a thread moving between a folder
// and a shelf keeps its element.
export function sidebarProjectFolderRows(input: FolderRowsInput): ReactNode[] {
  const rows = (folders: readonly SidebarProjectFolder[]) => {
    const firstProject = input.onAddProject
      ? folders.find((folder) => !folder.group.isScratch)
      : undefined;
    return folders.flatMap((folder) => {
      const items = folderRows(folder, input);
      if (folder === firstProject) {
        items.unshift(
          <ProjectsHeading
            key={`projects:${folder.key}`}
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
