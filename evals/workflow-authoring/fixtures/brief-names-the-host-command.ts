// Written the way an agent with only the skill would write it.
const { workflow, agent, daily, Tick } = T3;

export default [
  workflow(
    "run-watch",
    { version: 1, payload: Tick, triggers: [daily("08:00")] },
    Effect.fn(function* () {
      yield* agent("check", {
        project: "proj-1",
        brief: [
          "Report what needs attention in this server's workflows. Change nothing.",
          'List the paused runs with `"$T3CODE_CLI_PATH" workflow list --status paused`.',
          "The workflow files are in `~/.agentharbor/workflows/`.",
        ].join("\n"),
      });
    }),
  ),
];
