import { getTranslationsSnapshot, msg } from "gt-react";
import { expect, it } from "vite-plus/test";

import { getActiveLocale, m, setActiveLocale } from "../i18n/messages";
import { getLocalFileManagerName } from "./utils";

it("uses the Chinese name for Finder in the local folder action", async () => {
  const previous = getActiveLocale();
  await getTranslationsSnapshot("zh");
  try {
    setActiveLocale("zh");
    expect(m(msg("Open in {app}"), { app: getLocalFileManagerName("MacIntel") })).toBe(
      "在“访达”中打开",
    );
    setActiveLocale("en");
    expect(getLocalFileManagerName("MacIntel")).toBe("Finder");
  } finally {
    setActiveLocale(previous);
  }
});
