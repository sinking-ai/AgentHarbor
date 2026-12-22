import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef } from "@t3tools/contracts";
import { ActivityIcon, UsersIcon } from "lucide-react";
import { useGT, useLocale } from "gt-react";
import { lazy, Suspense, useState } from "react";
import { useUiStateStore } from "../../uiStateStore";
import {
  resolveSidebarRowStatus,
  resolveThreadLastVisitedAt,
  hasUnseenCompletion,
} from "../Sidebar.logic";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogPanel,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";

const TeamReviewPanel = lazy(() =>
  import("../workflows/TeamReviewPanel").then((module) => ({ default: module.TeamReviewPanel })),
);

interface Props {
  readonly currentKey?: string | null;
  readonly threads: readonly EnvironmentThreadShell[];
  readonly projects: ReadonlyMap<string, string>;
  readonly hosts: ReadonlyMap<EnvironmentId, string>;
  readonly onSelect: (ref: ScopedThreadRef) => void;
}
const groups = ["attention", "active", "done"] as const;
type Group = (typeof groups)[number];
const keyOf = (thread: EnvironmentThreadShell) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

export function activityRows(threads: Props["threads"], visits: Readonly<Record<string, string>>) {
  return threads.flatMap<{
    thread: EnvironmentThreadShell;
    key: string;
    group: Group;
    unread: boolean;
    status:
      | "approval"
      | "input"
      | "request"
      | "failed"
      | "limited"
      | "waiting"
      | "preparing"
      | "active"
      | "done";
  }>((thread) => {
    if (thread.archivedAt !== null) return [];
    const key = keyOf(thread);
    const row = {
      ...thread,
      lastVisitedAt: resolveThreadLastVisitedAt(thread.lastVisitedAt, visits[key]),
    };
    const status = resolveSidebarRowStatus(row);
    const unread = hasUnseenCompletion(row);
    switch (status) {
      case "approval":
      case "input":
      case "request":
      case "failed":
      case "limited":
        return [{ thread, key, status, group: "attention", unread: false }];
      case "connecting":
      case "reconnecting":
      case "offline":
        return [];
      default:
        if (
          status === "working" ||
          status === "preparing" ||
          thread.blockedOnThreadWait ||
          (status === "waiting" && thread.runtime?.status !== "idle")
        ) {
          const activity =
            thread.blockedOnThreadWait || status === "waiting"
              ? "waiting"
              : status === "preparing"
                ? "preparing"
                : "active";
          return [{ thread, key, status: activity, group: "active", unread: false }];
        }
        if (thread.latestRun?.status !== "completed") return [];
        return [{ thread, key, status: "done", group: "done", unread }];
    }
  });
}

export function AgentActivity({ threads, projects, hosts, onSelect, currentKey }: Props) {
  const gt = useGT();
  const visits = useUiStateStore((state) => state.threadLastVisitedAtById);
  const rows = activityRows(threads, visits);
  const [open, setOpen] = useState(false);
  const [team, setTeam] = useState(false);
  const current =
    open && team && currentKey ? threads.find((thread) => keyOf(thread) === currentKey) : undefined;
  const attention = rows.some((row) => row.group === "attention");
  const unread = rows.some((row) => row.group === "done" && row.unread);
  const title = gt("Agent activity");
  return (
    <>
      <SidebarHeaderIconButton
        label={gt("Team mode")}
        onClick={() => {
          setTeam(true);
          setOpen(true);
        }}
      >
        <UsersIcon />
      </SidebarHeaderIconButton>
      <SidebarHeaderIconButton
        label={title}
        onClick={() => {
          setTeam(false);
          setOpen(true);
        }}
      >
        <ActivityIcon />
        {attention || unread ? (
          <span
            aria-hidden
            className={
              attention
                ? "absolute top-0.5 right-0.5 size-1.5 rounded-full bg-warning"
                : "absolute top-0.5 right-0.5 size-1.5 rounded-full bg-info"
            }
          />
        ) : null}
      </SidebarHeaderIconButton>
      {open ? (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {team
                  ? gt("Start a review or open a team task on the selected host.")
                  : gt("Recent threads across projects and hosts. Select one to open it.")}
              </DialogDescription>
            </DialogHeader>
            <DialogPanel>
              <div className="mb-4 flex gap-2">
                <Button
                  size="sm"
                  variant={team ? "ghost" : "outline"}
                  aria-pressed={!team}
                  onClick={() => setTeam(false)}
                >
                  {gt("Threads")}
                </Button>
                <Button
                  size="sm"
                  variant={team ? "outline" : "ghost"}
                  aria-pressed={team}
                  onClick={() => setTeam(true)}
                >
                  {gt("Team mode")}
                </Button>
              </div>
              {team ? (
                <Suspense fallback={<p role="status">{gt("Loading team tasks…")}</p>}>
                  <TeamReviewPanel
                    preferred={
                      current
                        ? { environmentId: current.environmentId, projectId: current.projectId }
                        : undefined
                    }
                    onClose={() => setOpen(false)}
                  />
                </Suspense>
              ) : (
                <ActivityList
                  rows={rows}
                  projects={projects}
                  hosts={hosts}
                  onSelect={(ref) => {
                    setOpen(false);
                    onSelect(ref);
                  }}
                />
              )}
            </DialogPanel>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

function ActivityList({
  rows,
  projects,
  hosts,
  onSelect,
}: Omit<Props, "threads"> & { readonly rows: ReturnType<typeof activityRows> }) {
  const gt = useGT();
  const locale = useLocale();
  const [group, setGroup] = useState<Group | "all">("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(40);
  const labels = {
    all: gt("All"),
    attention: gt("Needs attention"),
    active: gt("Running"),
    done: gt("Completed"),
    input: gt("Input", { $context: "thread status: needs user input" }),
    approval: gt("Approval", { $context: "thread status: needs approval" }),
    request: gt("Request", { $context: "thread status: guest request" }),
    limited: gt("Limited", { $context: "thread status: usage limited" }),
    failed: gt("Failed", { $context: "thread status" }),
    waiting: gt("Waiting", { $context: "thread status" }),
    preparing: gt("Setting up"),
  };
  const byKey = new Map(rows.map((row) => [row.key, row.thread]));
  const needle = query.toLowerCase().trim();
  const matches = rows
    .map((row) => {
      const { thread } = row;
      const parentId = thread.lineage.parentThreadId;
      const parent = parentId
        ? byKey.get(scopedThreadKey(scopeThreadRef(thread.environmentId, parentId)))
        : undefined;
      const detail = [
        hosts.get(thread.environmentId) ?? thread.environmentId,
        projects.get(thread.environmentId + ":" + thread.projectId),
        thread.modelSelection.model,
        thread.branch,
      ]
        .filter(Boolean)
        .join(" · ");
      return { ...row, parent, detail };
    })
    .filter(
      ({ thread, detail, parent }) =>
        !needle || [thread.title, detail, parent?.title].join(" ").toLowerCase().includes(needle),
    );
  const visible = matches
    .filter((row) => group === "all" || row.group === group)
    .sort(
      (a, b) =>
        groups.indexOf(a.group) - groups.indexOf(b.group) ||
        b.thread.updatedAt.localeCompare(a.thread.updatedAt),
    );
  return (
    <div className="grid gap-3">
      <Input
        type="search"
        aria-label={gt("Search threads")}
        placeholder={gt("Search threads")}
        value={query}
        onChange={(e) => {
          setQuery(e.currentTarget.value);
          setLimit(40);
        }}
      />
      <div className="flex flex-wrap gap-1">
        {(["all", ...groups] as const).map((item) => (
          <Button
            size="sm"
            key={item}
            variant={group === item ? "outline" : "ghost"}
            aria-pressed={item === group}
            onClick={() => {
              setGroup(item);
              setLimit(40);
            }}
          >
            {labels[item]}{" "}
            {item === "all" ? matches.length : matches.filter((row) => row.group === item).length}
          </Button>
        ))}
      </div>
      <div className="max-h-[52dvh] overflow-y-auto">
        {!visible.length ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {gt("No matching threads")}
          </p>
        ) : null}
        {visible
          .slice(0, limit)
          .map(({ thread, status, key, group: bucket, detail, parent, unread }) => (
            <button
              key={key}
              type="button"
              className="flex w-full items-center gap-3 rounded-md border-b px-2 py-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset"
              onClick={() => onSelect(scopeThreadRef(thread.environmentId, thread.id))}
            >
              <span className="grid min-w-0 flex-1 gap-1">
                <span className="truncate text-sm font-medium">
                  {unread ? (
                    <span className="mr-1 inline-block size-1.5 rounded-full bg-info" />
                  ) : null}
                  {thread.title}
                </span>
                <span className="truncate text-xs text-muted-foreground">{detail}</span>
                {parent ? (
                  <span className="truncate text-xs text-muted-foreground">↳ {parent.title}</span>
                ) : null}
              </span>
              <span className="grid shrink-0 gap-1 text-right text-xs">
                <span
                  className={
                    bucket === "attention"
                      ? "text-warning-foreground"
                      : bucket === "active"
                        ? "text-info-foreground"
                        : "text-muted-foreground"
                  }
                >
                  {labels[status]}
                </span>
                <span className="text-muted-foreground">
                  {new Date(thread.updatedAt).toLocaleString(locale, {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
              </span>
            </button>
          ))}
        {visible.length > limit ? (
          <Button size="sm" variant="ghost" onClick={() => setLimit((n) => n + 40)}>
            {gt("Show more")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
