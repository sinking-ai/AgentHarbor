// Written the way an agent with only the skill would write it.
// On a machine that also has AgentVela, this command opens that app's data.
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
          "List the paused runs with `agentharbor workflow list --status paused`.",
          "The workflow files are in `~/.agentharbor/workflows/`.",
        ].join("\n"),
      });
    }),
  ),
];
