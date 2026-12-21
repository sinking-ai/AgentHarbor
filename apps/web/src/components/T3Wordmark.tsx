import type { ComponentPropsWithoutRef } from "react";

export function T3Wordmark(props: Omit<ComponentPropsWithoutRef<"img">, "src" | "alt">) {
  return <img {...props} src="/harbor/48.png" alt="" />;
}
