import { describe, expect, it, vi } from "vite-plus/test";

import indexHtml from "../index.html?raw";

const script = indexHtml.match(/<script>\s*(const startupLabel =[\s\S]*?)<\/script>/)?.[1];
if (!script) throw new Error("Missing startup status script");

const execute = new Function("window", "document", "navigator", "setTimeout", script);

function start(read?: () => Promise<unknown>) {
  const label = { isConnected: true, lang: "", textContent: "" };
  const timers = new Map<number, () => void | Promise<void>>();
  execute(
    { desktopBridge: read && { getDatabaseMigrationProgress: read } },
    { getElementById: () => label },
    { language: "zh-CN" },
    (callback: () => void | Promise<void>, delay: number) => timers.set(delay, callback),
  );
  return { label, timers };
}

describe("startup status", () => {
  it("keeps fast launches quiet and follows the app language when settings arrive", () => {
    const { label, timers } = start();
    expect(label.textContent).toBe("");
    timers.get(900)?.();
    expect(label.textContent).toBe("正在启动 AgentHarbor…");
    label.lang = "en";
    timers.get(8000)?.();
    expect(label.textContent).toContain("system prompt");
  });

  it("keeps migration progress visible until complete and stops polling after mount", async () => {
    const read = vi.fn().mockResolvedValueOnce({ current: 2, total: 5 }).mockResolvedValue(null);
    const { label, timers } = start(read);
    await Promise.resolve();
    timers.get(8000)?.();
    expect(label.textContent).toBe("正在升级数据库（2/5）");
    await timers.get(1000)?.();
    expect(label.textContent).toContain("系统提示");
    label.isConnected = false;
    await timers.get(1000)?.();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("shows the slow-start hint even when IPC never responds", () => {
    const { label, timers } = start(() => new Promise(() => {}));
    timers.get(8000)?.();
    expect(label.textContent).toContain("系统提示");
  });
});
