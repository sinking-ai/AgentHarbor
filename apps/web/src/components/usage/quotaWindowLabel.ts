import { useGT } from "gt-react";

// Servers join a model group and a period with " · ". Only the period is ours to translate.
export function useQuotaWindowLabel() {
  const gt = useGT();
  const translate = (part: string): string => {
    switch (part.trim().toLowerCase()) {
      case "5h":
        return gt("5h", { $context: "five-hour quota period" });
      case "session (5h)":
        return gt("Session (5h)");
      case "daily":
        return gt("Daily");
      case "weekly":
        return gt("Weekly");
      case "monthly":
        return gt("Monthly");
      default:
        return part;
    }
  };
  return (label: string): string => label.split(" · ").map(translate).join(" · ");
}
