/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useCallback } from "react";
import useSWR, { useSWRConfig } from "swr";
import { setToast } from "@plane/blocks/toast";
import { setChangesByItself } from "@/store/issue/helpers/automated-changes";
import { plivixService } from "@/services/plivix.service";
import type { TFieldValue, TSpaceExtras, TTaskExtras, TTaskRef } from "@/services/plivix.service";

const spaceKey = (projectId: string) => `PLIVIX_SPACE_EXTRAS_${projectId}`;
const taskKey = (issueId: string) => `PLIVIX_TASK_EXTRAS_${issueId}`;

/** Fields, checklist counts and repeating tasks of a space */
export const useSpaceExtras = (workspaceSlug: string | undefined, projectId: string | null | undefined) =>
  useSWR(
    workspaceSlug && projectId ? spaceKey(projectId) : null,
    async () => {
      const extras = await plivixService.spaceExtras(workspaceSlug ?? "", projectId ?? "");
      setChangesByItself(projectId ?? "", extras.is_automated || extras.repeating.length > 0);
      return extras;
    },
    { dedupingInterval: 10_000 }
  );

export const useRefreshSpaceExtras = () => {
  const { mutate } = useSWRConfig();
  return useCallback((projectId: string) => void mutate(spaceKey(projectId)), [mutate]);
};

/** Checklists, repeat and field values of one task. Every change shows at once and is then saved. */
export const useTaskExtras = (task: TTaskRef) => {
  const { data, mutate, error } = useSWR(taskKey(task.issueId), () => plivixService.taskExtras(task));
  const refreshSpace = useRefreshSpaceExtras();

  const change = async (save: () => Promise<unknown>, optimistic?: (extras: TTaskExtras) => TTaskExtras) => {
    if (data && optimistic) void mutate(optimistic(data), { revalidate: false });
    try {
      await save();
    } catch {
      setToast({ type: "error", title: "Not saved", message: "Please try again in a moment." });
    }
    await mutate();
    refreshSpace(task.projectId);
  };

  return { extras: data, error, change, refresh: mutate };
};

/** Saves the value of a field, and shows it at once in the list and in the task window. */
export const useSetFieldValue = (workspaceSlug: string, projectId: string) => {
  const { mutate } = useSWRConfig();
  return async (issueId: string, fieldId: string, value: TFieldValue) => {
    void mutate<TSpaceExtras>(
      spaceKey(projectId),
      (extras) =>
        extras && {
          ...extras,
          values: { ...extras.values, [issueId]: { ...extras.values[issueId], [fieldId]: value } },
        },
      { revalidate: false }
    );
    try {
      await plivixService.setFieldValue({ workspaceSlug, projectId, issueId }, fieldId, value);
    } catch (error) {
      const message = (error as { value?: string })?.value ?? "Please try again in a moment.";
      setToast({ type: "error", title: "Not saved", message: String(message) });
    }
    await Promise.all([mutate(spaceKey(projectId)), mutate(taskKey(issueId))]);
  };
};
