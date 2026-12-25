/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { TStateGroups } from "@plane/types";
import { StateGroupIcon } from "@plane/blocks/icons";
import { cn } from "@plane/utils";

type Props = { name: string; color?: string; group?: TStateGroups; className?: string };

/** The filled status label at the top of a group of tasks. */
export function StatusPill({ name, color = "#60646c", group, className }: Props) {
  return (
    <span
      className={cn(
        "inline-flex h-5.5 max-w-full min-w-0 items-center gap-1.5 rounded-sm pr-2 pl-1.5 text-caption-sm-semibold tracking-wide text-white uppercase",
        className
      )}
      // A little black keeps white text readable on light status colors, such as yellow
      style={{ backgroundColor: `color-mix(in oklab, ${color}, black 14%)` }}
    >
      {group && <StateGroupIcon stateGroup={group} color="#ffffff" className="size-3.5 shrink-0" />}
      <span className="truncate">{name}</span>
    </span>
  );
}
