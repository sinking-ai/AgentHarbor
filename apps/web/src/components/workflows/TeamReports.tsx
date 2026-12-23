import type { WorkflowStep } from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";

import ChatMarkdown from "../ChatMarkdown";

const decodeReport = Schema.decodeUnknownOption(
  Schema.Struct({ findings: Schema.Array(Schema.String), evidence: Schema.String }),
);

export function TeamReports({ steps }: { steps: readonly WorkflowStep[] }) {
  const gt = useGT();
  const reports = [
    { name: "review", title: gt("Code review") },
    { name: "tests", title: gt("Test coverage") },
  ].flatMap(({ name, title }) =>
    Option.match(decodeReport(steps.find((step) => step.name === name)?.result), {
      onNone: () => [],
      onSome: (report) => [{ name, title, ...report }],
    }),
  );
  if (reports.length === 0) return null;
  return (
    <section
      aria-label={gt("Team reports")}
      className="grid items-start gap-3 pb-3 @2xl/team:grid-cols-2"
    >
      {reports.map(({ name, title, findings, evidence }) => (
        <article key={name} aria-label={title} className="min-w-0 rounded-lg border p-3 text-sm">
          <h3 className="flex items-baseline justify-between gap-2 font-medium">
            {title}
            <span className="text-xs font-normal text-muted-foreground">
              {gt("{count, plural, one {{count} finding} other {{count} findings}}", {
                count: findings.length,
              })}
            </span>
          </h3>
          {findings.length === 0 ? null : (
            <ol className="mt-2 list-decimal space-y-2 ps-5 marker:text-muted-foreground">
              {findings.map((finding) => (
                <li key={finding} className="ps-1">
                  <ChatMarkdown text={finding} cwd={undefined} className="text-sm" />
                </li>
              ))}
            </ol>
          )}
          {evidence.trim() === "" ? null : (
            <details className="mt-3 border-t pt-2">
              <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                {gt("How it was checked")}
              </summary>
              <ChatMarkdown text={evidence} cwd={undefined} className="mt-2 text-sm" />
            </details>
          )}
        </article>
      ))}
    </section>
  );
}
