/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ReactNode } from "react";
import { cn } from "@plane/utils";

export type TViewTab = { key: string; label: string; icon: ReactNode; isActive: boolean; onSelect: () => void };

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
            "relative flex shrink-0 items-center gap-1.5 px-2 text-body-xs-medium whitespace-nowrap text-tertiary outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:ring-inset",
            tab.isActive &&
              "text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent-primary"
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
