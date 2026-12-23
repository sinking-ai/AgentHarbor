export const CLI_COMMAND = "agentharbor";

/** `agentvela` was the command up to 0.1.39; launchers with that name still work and update. */
export const CLI_COMMANDS = [CLI_COMMAND, "agentvela"] as const;

export const cliLauncherName = (
  platform: NodeJS.Platform,
  command: (typeof CLI_COMMANDS)[number] = CLI_COMMAND,
) => (platform === "win32" ? `${command}.cmd` : command);

export const cliLauncherNames = (platform: NodeJS.Platform) =>
  CLI_COMMANDS.map((command) => cliLauncherName(platform, command));
