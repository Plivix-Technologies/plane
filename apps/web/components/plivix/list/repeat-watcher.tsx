/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect } from "react";
import { observer } from "mobx-react";
import type { EIssuesStoreType } from "@plane/types";
import { useIssues } from "@/hooks/store/use-issues";
import { useProjectState } from "@/hooks/store/use-project-state";
import { REPEAT_DELAY } from "../task/repeat-button";
import { useSpaceExtras } from "../use-extras";

type Props = {
  workspaceSlug: string;
  projectId: string;
  /** The list, sprint or saved view that is open */
  entityId: string | undefined;
  storeType:
    | EIssuesStoreType.PROJECT
    | EIssuesStoreType.MODULE
    | EIssuesStoreType.CYCLE
    | EIssuesStoreType.PROJECT_VIEW;
};

/** Loads the tasks again a moment after a repeating task is done, because the server then brings it back. */
export const RepeatWatcher = observer(function RepeatWatcher(props: Props) {
  const { workspaceSlug, projectId, entityId, storeType } = props;
  const { data, mutate } = useSpaceExtras(workspaceSlug, projectId);
  const { issues, issueMap } = useIssues(storeType);
  const { getStateById } = useProjectState();
  const done = (data?.repeating ?? [])
    .filter((id) => getStateById(issueMap[id]?.state_id)?.group === "completed")
    .join();

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => {
      // The stores differ only in the last argument, which the one of a space leaves out
      const reload = issues.fetchIssuesWithExistingPagination as (...args: (string | undefined)[]) => Promise<unknown>;
      void reload(workspaceSlug, projectId, "mutation", entityId);
      void mutate();
    }, REPEAT_DELAY);
    return () => clearTimeout(timer);
  }, [done, issues, mutate, workspaceSlug, projectId, entityId]);

  return null;
});
