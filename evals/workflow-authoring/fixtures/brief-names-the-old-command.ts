// Written the way an agent with only the skill would write it.
// The mistake the case exists for: names AgentHarbor does not use.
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
          "List the paused runs with `t3 workflow list --status paused`.",
          "The workflow files are in `~/.t3/workflows/`.",
        ].join("\n"),
      });
    }),
  ),
];
