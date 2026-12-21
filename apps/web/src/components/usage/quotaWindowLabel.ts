import { useGT } from "gt-react";

// Preserve provider-specific window names (for example, model names and plan tiers).
export function useQuotaWindowLabel() {
  const gt = useGT();
  return (label: string): string => {
    switch (label.trim().toLowerCase()) {
      case "daily":
        return gt("Daily");
      case "weekly":
        return gt("Weekly");
      case "monthly":
        return gt("Monthly");
      default:
        return label;
    }
  };
}
