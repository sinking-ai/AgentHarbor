import { useAtom } from "@effect/atom-react";
import { Atom } from "effect/reactivity";
import { useGT } from "gt-react";
import { ChartNoAxesColumnIcon } from "lucide-react";
import { SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { UsageDialog } from "./UsageDialog";

export const usageDialogOpen = Atom.make(false);

/** Follows the quota slot and gives way to it, because its popover opens the same dialog. */
export function SidebarUsageButton() {
  const gt = useGT();
  const [open, setOpen] = useAtom(usageDialogOpen);
  return (
    <SidebarMenuItem className="shrink-0 peer-[:not(:empty)]/quota:hidden">
      <SharedTooltipTrigger
        label={gt("Usage")}
        render={
          <SidebarMenuButton
            aria-label={gt("Usage")}
            size="icon"
            className="@max-[14.5rem]/footer:w-6"
            onClick={() => setOpen(true)}
          >
            <ChartNoAxesColumnIcon />
          </SidebarMenuButton>
        }
      />
      {open ? <UsageDialog onClose={() => setOpen(false)} /> : null}
    </SidebarMenuItem>
  );
}
