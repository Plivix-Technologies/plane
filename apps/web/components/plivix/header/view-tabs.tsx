/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ComponentType, ReactNode } from "react";
import { cn } from "@plane/utils";

export type TViewTab = { key: string; label: string; icon: ReactNode; isActive: boolean; onSelect: () => void };

/** Every kind of view has its own color, so it can be found at a glance */
export const VIEW_COLORS: Record<string, string> = {
  list: "#8a4fd0",
  kanban: "#3a63d8",
  calendar: "#d9336c",
  spreadsheet: "#1f8a5b",
  gantt_chart: "#d64545",
};

export function ViewIcon({ icon: ViewGlyph, color }: { icon: ComponentType<{ className?: string }>; color?: string }) {
  return (
    <span className="grid size-4 shrink-0 place-items-center rounded-sm text-white" style={{ backgroundColor: color }}>
      <ViewGlyph className="size-3" />
    </span>
  );
}

/** The row of views under the title, such as List, Board and Calendar. */
export function ViewTabs({ tabs, trailing }: { tabs: TViewTab[]; trailing?: ReactNode }) {
  return (
    <div className="no-scrollbar flex h-9 items-stretch gap-1 overflow-x-auto px-3 md:px-4">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={tab.isActive}
          onClick={() => !tab.isActive && tab.onSelect()}
          className={cn(
            "relative flex shrink-0 items-center gap-1.5 px-2 text-body-sm-medium whitespace-nowrap text-tertiary outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:ring-inset",
            tab.isActive &&
              "text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-(--txt-primary)"
          )}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
      {trailing}
    </div>
  );
}
