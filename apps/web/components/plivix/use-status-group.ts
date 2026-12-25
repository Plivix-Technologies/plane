/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { STATE_GROUPS } from "@plane/constants";
import type { TStateGroups } from "@plane/types";
import { useProjectState } from "@/hooks/store/use-project-state";

/** The color and icon of a group of tasks, when the tasks are grouped by status. */
export const useStatusGroup = (groupBy: string | null | undefined, groupId: string) => {
  const { getStateById } = useProjectState();
  if (groupBy === "state") return getStateById(groupId);
  if (groupBy !== "state_detail.group" || !(groupId in STATE_GROUPS)) return undefined;
  const group = groupId as TStateGroups;
  return { group, color: STATE_GROUPS[group].color };
};
