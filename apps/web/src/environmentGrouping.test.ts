import { EnvironmentId, ProjectId, ProviderInstanceId } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { describe, expect, it } from "vite-plus/test";

import {
  deriveLogicalProjectKeyFromSettings,
  pickableProjectGroups,
} from "@t3tools/client-runtime/state/project-grouping";
import {
  buildSidebarProjectPickerEntries,
  orderedSidebarFolders,
  buildSidebarProjectSnapshots,
  resolveSidebarProjectScopeKey,
  getSidebarProjectSettingsKey,
} from "./sidebarProjectGrouping";
import type { Project } from "./types";

const primaryEnvironmentId = EnvironmentId.make("env-primary");
const remoteEnvironmentId = EnvironmentId.make("env-remote");
const repositoryIdentity = {
  canonicalKey: "github.com/example/shared-repo",
  locator: {
    source: "git-remote" as const,
    remoteName: "origin",
    remoteUrl: "https://github.com/example/shared-repo.git",
  },
};
const defaultGroupingSettings = {
  sidebarProjectGroupingMode: "repository" as const,
  sidebarProjectGroupingOverrides: {},
};

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: ProjectId.make("project-1"),
    environmentId: primaryEnvironmentId,
    title: "shared-repo",
    workspaceRoot: "/tmp/shared-repo",
    repositoryIdentity: null,
    defaultModelSelection: {
      instanceId: ProviderInstanceId.make("codex"),
      model: "gpt-5-codex",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    scripts: [],
    ...overrides,
  };
}

describe("orderedSidebarFolders", () => {
  const groups = buildSidebarProjectSnapshots({
    projects: ["recent", "archived", "scratch", "middle", "pinned"].map((title) =>
      makeProject({
        title,
        id: ProjectId.make(title),
        workspaceRoot: `/work/${title}`,
        ...(title === "scratch" ? { isScratch: true as const } : {}),
        ...(title === "pinned" ? { pinnedAt: "2026-01-01T00:00:00Z" } : {}),
        ...(title === "archived" ? { archivedAt: "2026-01-01T00:00:00Z" } : {}),
      }),
    ),
    settings: DEFAULT_CLIENT_SETTINGS,
    primaryEnvironmentId,
    resolveEnvironmentLabel: () => null,
  });

  it("keeps the configured order between scratch and archives even when an older project is pinned", () => {
    expect(orderedSidebarFolders(groups, []).map((group) => group.title)).toEqual([
      "scratch",
      "recent",
      "middle",
      "pinned",
      "archived",
    ]);
    expect(pickableProjectGroups(groups)[0]?.title).toBe("pinned");
  });

  it("uses the selected scope as a filter, not the picker order", () => {
    const selected = pickableProjectGroups(groups).filter((group) => group.title !== "middle");
    expect(orderedSidebarFolders(groups, selected).map((group) => group.title)).toEqual([
      "scratch",
      "recent",
      "pinned",
    ]);
  });
});

describe("environment grouping", () => {
  it("distinguishes same-name checkouts by folder without changing titles or routing", () => {
    const roots = ["/desktop/对话/api", "/desktop/阿里云/api/", String.raw`D:\work7\api`];
    const projects = roots.map((workspaceRoot, i) =>
      makeProject({
        id: ProjectId.make(String(i)),
        workspaceRoot,
        title: "api",
        repositoryIdentity,
      }),
    );
    const input = {
      projects,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
      settings: DEFAULT_CLIENT_SETTINGS,
    };
    const groups = buildSidebarProjectSnapshots(input);
    expect(groups.map((group) => group.displayName)).toEqual([
      "对话 / api",
      "阿里云 / api",
      "work7 / api",
    ]);
    expect(groups.map((group) => group.title)).toEqual(["api", "api", "api"]);
    expect(groups.map((group) => group.memberProjectRefs)).toEqual(
      projects.map(({ id }) => [{ environmentId: primaryEnvironmentId, projectId: id }]),
    );
    expect(
      buildSidebarProjectSnapshots({ ...input, projects: [projects[0]!] })[0]?.displayName,
    ).toBe("api");
    expect(
      buildSidebarProjectSnapshots({ ...input, settings: defaultGroupingSettings }),
    ).toHaveLength(1);
  });

  it("includes another ancestor when parents match and preserves unique aliases", () => {
    const projects = ["/home/a/work/api", "/home/b/work/api", "/home/c/api"].map(
      (workspaceRoot, i) =>
        makeProject({
          id: ProjectId.make(String(i)),
          workspaceRoot,
          title: i === 2 ? "custom" : "api",
        }),
    );
    const groups = buildSidebarProjectSnapshots({
      projects,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
      settings: defaultGroupingSettings,
    });
    expect(groups.map((group) => group.displayName)).toEqual([
      "a/work / api",
      "b/work / api",
      "custom",
    ]);
  });

  it("distinguishes sibling folders with the same custom title", () => {
    const projects = ["api", "client"].map((folder) =>
      makeProject({
        id: ProjectId.make(folder),
        workspaceRoot: `/work/${folder}`,
        title: "demo",
        hasCustomTitle: true,
      }),
    );
    const groups = buildSidebarProjectSnapshots({
      projects,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
      settings: DEFAULT_CLIENT_SETTINGS,
    });
    expect(groups.map((group) => group.displayName)).toEqual(["api / demo", "client / demo"]);
  });

  it("opens physical scratch settings from the merged filter, including a remote thread target", () => {
    const local = makeProject({
      title: "No project",
      workspaceRoot: "/local/scratch",
      isScratch: true,
    });
    const remote = makeProject({
      title: "No project",
      id: ProjectId.make("remote-scratch"),
      environmentId: remoteEnvironmentId,
      workspaceRoot: "/remote/scratch",
      isScratch: true,
    });
    const input = {
      projects: [local, remote],
      settings: defaultGroupingSettings,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
    };
    const filters = buildSidebarProjectSnapshots({ ...input, groupScratchProjects: true });
    const settingsGroups = buildSidebarProjectSnapshots(input);
    expect(filters).toHaveLength(1);
    expect(settingsGroups).toHaveLength(2);
    expect(settingsGroups.map((group) => group.memberProjectRefs)).toEqual([
      [{ environmentId: local.environmentId, projectId: local.id }],
      [{ environmentId: remote.environmentId, projectId: remote.id }],
    ]);
    expect(getSidebarProjectSettingsKey(filters[0]!, defaultGroupingSettings, input.projects)).toBe(
      settingsGroups[0]?.projectKey,
    );
    expect(
      getSidebarProjectSettingsKey(filters[0]!, defaultGroupingSettings, input.projects, {
        environmentId: remote.environmentId,
        projectId: remote.id,
      }),
    ).toBe(settingsGroups[1]?.projectKey);
  });

  it.each(["repository", "repository_path"] as const)(
    "migrates a scratch scope selected before config in %s mode",
    (mode) => {
      const project = makeProject({
        workspaceRoot: "/repo/scratch",
        repositoryIdentity: { ...repositoryIdentity, rootPath: "/repo" },
      });
      const settings = { ...defaultGroupingSettings, sidebarProjectGroupingMode: mode };
      const key = deriveLogicalProjectKeyFromSettings(project, settings);
      const groups = buildSidebarProjectSnapshots({
        projects: [{ ...project, isScratch: true }],
        groupScratchProjects: true,
        settings,
        primaryEnvironmentId,
        resolveEnvironmentLabel: () => null,
      });
      expect(
        resolveSidebarProjectScopeKey({ groups, key, settings, canClearMissingScope: true }),
      ).toBe(groups[0]?.projectKey);
    },
  );

  it("prefers an existing ordinary repository scope over a scratch alias", () => {
    const scratch = makeProject({ isScratch: true, repositoryIdentity });
    const ordinary = makeProject({
      id: ProjectId.make("ordinary"),
      workspaceRoot: "/ordinary",
      repositoryIdentity,
    });
    const groups = buildSidebarProjectSnapshots({
      projects: [scratch, ordinary],
      groupScratchProjects: true,
      settings: defaultGroupingSettings,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
    });
    const key = deriveLogicalProjectKeyFromSettings(ordinary, defaultGroupingSettings);
    expect(resolveSidebarProjectScopeKey({ groups, key, canClearMissingScope: true })).toBe(key);
  });

  it("dedupes stale project rows with the same environment and workspace path", () => {
    const duplicate = makeProject({
      id: ProjectId.make("project-duplicate"),
      workspaceRoot: "/tmp/shared-repo/",
      repositoryIdentity,
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const primary = makeProject({
      id: ProjectId.make("project-primary"),
      repositoryIdentity,
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    const remote = makeProject({
      id: ProjectId.make("project-remote"),
      environmentId: remoteEnvironmentId,
      workspaceRoot: "/tmp/shared-repo",
      repositoryIdentity,
    });

    const snapshots = buildSidebarProjectSnapshots({
      projects: [primary, duplicate, remote],
      settings: defaultGroupingSettings,
      primaryEnvironmentId,
      resolveEnvironmentLabel: (environmentId) =>
        environmentId === remoteEnvironmentId ? "remote" : "primary",
    });

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.groupedProjectCount).toBe(2);
    expect(snapshots[0]?.memberProjects.map((project) => project.id)).toEqual([
      primary.id,
      remote.id,
    ]);
  });

  it("dedupes stale project rows before logical grouping", () => {
    const staleWithoutRepositoryIdentity = makeProject({
      id: ProjectId.make("project-stale"),
      repositoryIdentity: null,
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const canonical = makeProject({
      id: ProjectId.make("project-canonical"),
      repositoryIdentity,
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    const remote = makeProject({
      id: ProjectId.make("project-remote"),
      environmentId: remoteEnvironmentId,
      repositoryIdentity,
    });

    const snapshots = buildSidebarProjectSnapshots({
      projects: [staleWithoutRepositoryIdentity, canonical, remote],
      settings: defaultGroupingSettings,
      primaryEnvironmentId,
      resolveEnvironmentLabel: (environmentId) =>
        environmentId === remoteEnvironmentId ? "remote" : "primary",
    });

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.projectKey).toBe(repositoryIdentity.canonicalKey);
    expect(snapshots[0]?.memberProjects.map((project) => project.id)).toEqual([
      canonical.id,
      remote.id,
    ]);
    expect(snapshots[0]?.memberProjectRefs).toEqual([
      {
        environmentId: primaryEnvironmentId,
        projectId: staleWithoutRepositoryIdentity.id,
      },
      { environmentId: primaryEnvironmentId, projectId: canonical.id },
      { environmentId: remoteEnvironmentId, projectId: remote.id },
    ]);

    const [pickerEntry] = buildSidebarProjectPickerEntries({
      groups: snapshots,
      preferredProjectRef: {
        environmentId: primaryEnvironmentId,
        projectId: staleWithoutRepositoryIdentity.id,
      },
    });
    expect(pickerEntry?.isPreferred).toBe(true);
    expect(pickerEntry?.targetProject.id).toBe(canonical.id);
  });

  it("keeps the current environment when available and falls back otherwise", () => {
    const currentPrimary = makeProject({ repositoryIdentity });
    const currentRemote = makeProject({
      id: ProjectId.make("current-remote"),
      environmentId: remoteEnvironmentId,
      repositoryIdentity,
    });
    const destinationRepositoryIdentity = {
      canonicalKey: "github.com/example/destination",
      locator: {
        source: "git-remote" as const,
        remoteName: "origin",
        remoteUrl: "https://github.com/example/destination.git",
      },
    };
    const destinationPrimary = makeProject({
      id: ProjectId.make("destination-primary"),
      title: "destination",
      workspaceRoot: "/tmp/destination",
      repositoryIdentity: destinationRepositoryIdentity,
    });
    const destinationRemoteIdentity = {
      ...destinationRepositoryIdentity,
      rootPath: "/remote/destination",
    };
    const destinationRemoteSubfolder = makeProject({
      id: ProjectId.make("destination-remote-subfolder"),
      environmentId: remoteEnvironmentId,
      title: "destination-app",
      workspaceRoot: "/remote/destination/app",
      repositoryIdentity: destinationRemoteIdentity,
    });
    const destinationRemote = makeProject({
      id: ProjectId.make("destination-remote"),
      environmentId: remoteEnvironmentId,
      title: "destination",
      workspaceRoot: "/remote/destination",
      repositoryIdentity: destinationRemoteIdentity,
    });
    const fallbackPrimary = makeProject({
      id: ProjectId.make("fallback-primary"),
      title: "fallback",
      workspaceRoot: "/tmp/fallback",
    });
    const groups = buildSidebarProjectSnapshots({
      projects: [
        currentPrimary,
        currentRemote,
        destinationPrimary,
        destinationRemoteSubfolder,
        destinationRemote,
        fallbackPrimary,
      ],
      settings: defaultGroupingSettings,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
    });

    const entries = buildSidebarProjectPickerEntries({
      groups,
      preferredProjectRef: {
        environmentId: remoteEnvironmentId,
        projectId: currentRemote.id,
      },
    });
    const destination = entries.find(
      (entry) => entry.group.projectKey === destinationRepositoryIdentity.canonicalKey,
    );
    const fallback = entries.find((entry) => entry.group.displayName === "fallback");

    expect(destination?.targetProject).toMatchObject({
      environmentId: remoteEnvironmentId,
      id: destinationRemote.id,
    });
    expect(fallback?.targetProject).toMatchObject({
      environmentId: primaryEnvironmentId,
      id: fallbackPrimary.id,
    });
  });

  it("targets an open copy when the preferred project is archived", () => {
    const archived = makeProject({
      repositoryIdentity,
      archivedAt: "2026-01-02T00:00:00.000Z",
    });
    const open = makeProject({
      id: ProjectId.make("open-copy"),
      environmentId: remoteEnvironmentId,
      repositoryIdentity,
    });
    const groups = buildSidebarProjectSnapshots({
      projects: [archived, open],
      settings: defaultGroupingSettings,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
    });
    const [entry] = buildSidebarProjectPickerEntries({
      groups: pickableProjectGroups(groups),
      preferredProjectRef: { environmentId: archived.environmentId, projectId: archived.id },
    });

    expect(entry?.targetProject).toMatchObject({ environmentId: open.environmentId, id: open.id });
    expect(entry?.group.memberProjectRefs).toContainEqual({
      environmentId: archived.environmentId,
      projectId: archived.id,
    });
  });

  it("puts the preferred project before pinned projects", () => {
    const project = (title: string, pinnedAt: string | null = null) =>
      makeProject({
        id: ProjectId.make(title),
        title,
        workspaceRoot: `/tmp/${title}`,
        repositoryIdentity: null,
        pinnedAt,
      });
    const current = project("current");
    const groups = buildSidebarProjectSnapshots({
      projects: [project("other"), project("pinned", "2026-01-01T00:00:00.000Z"), current],
      settings: defaultGroupingSettings,
      primaryEnvironmentId,
      resolveEnvironmentLabel: () => null,
    });
    const entries = buildSidebarProjectPickerEntries({
      groups: pickableProjectGroups(groups),
      preferredProjectRef: { environmentId: current.environmentId, projectId: current.id },
    });
    expect(entries.map((entry) => entry.group.displayName)).toEqual(["current", "pinned", "other"]);
  });
});
