/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useParams } from "next/navigation";
import { CheckSquareOutline, RepeatOutline } from "@makeplane/propel/icons";
import { useSpaceExtras } from "../use-extras";

/** How far the checklists of a task are, and if it repeats */
export function TaskBadges({ projectId, issueId }: { projectId: string | null | undefined; issueId: string }) {
  const { workspaceSlug } = useParams();
  const { data } = useSpaceExtras(workspaceSlug?.toString(), projectId);
  const [done, total] = data?.checklists[issueId] ?? [0, 0];
  const isRepeating = !!data?.repeating.includes(issueId);
  if (!total && !isRepeating) return null;
  return (
    <span className="flex shrink-0 items-center gap-2 text-caption-sm-medium text-tertiary">
      {total > 0 && (
        <span title={`${done} of ${total} checklist items done`} className="flex items-center gap-0.5">
          <CheckSquareOutline className="size-3.5" />
          {done}/{total}
        </span>
      )}
      {isRepeating && <RepeatOutline role="img" aria-label="Repeats" className="size-3.5" />}
    </span>
  );
}
