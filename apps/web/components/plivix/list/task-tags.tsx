/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { observer } from "mobx-react";
import { useLabel } from "@/hooks/store/use-label";

/** The labels of a task as small colored tags */
export const TaskTags = observer(function TaskTags({ labelIds, max = 3 }: { labelIds: string[]; max?: number }) {
  const { labelMap } = useLabel();
  const labels = labelIds.flatMap((id) => labelMap[id] ?? []);
  if (!labels.length) return null;
  return (
    <span className="flex min-w-0 shrink items-center gap-1">
      {labels.slice(0, max).map(({ id, name, color }) => (
        <span
          key={id}
          className="max-w-28 truncate rounded-sm px-1.5 py-px text-caption-sm-medium"
          style={{
            backgroundColor: `color-mix(in oklab, ${color}, transparent 82%)`,
            color: `color-mix(in oklab, ${color}, var(--txt-primary) 45%)`,
          }}
        >
          {name}
        </span>
      ))}
      {labels.length > max && <span className="text-caption-sm-medium text-tertiary">+{labels.length - max}</span>}
    </span>
  );
});
