/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { useEffect } from "react";
import useSWR from "swr";
import { useModule } from "@/hooks/store/use-module";
import { plivixService } from "@/services/plivix.service";
import type { THierarchy } from "@/services/plivix.service";

const EMPTY: THierarchy = { folders: [], lists: [] };

export const hierarchyKey = (workspaceSlug: string) => `PLIVIX_HIERARCHY_${workspaceSlug}`;

/** Folders and lists of all spaces. Use it in a component wrapped in `observer`. */
export const useHierarchy = (workspaceSlug: string | undefined) => {
  const { moduleMap } = useModule();
  const { data, isLoading, mutate } = useSWR(workspaceSlug ? hierarchyKey(workspaceSlug) : null, () =>
    plivixService.hierarchy(workspaceSlug ?? "")
  );
  // Lists are also created, renamed and archived through Plane's own screens
  const signature = Object.values(moduleMap ?? {})
    .map((list) => `${list.id}${list.name}${list.archived_at ?? ""}`)
    .join();
  useEffect(() => {
    if (signature) void mutate();
  }, [signature, mutate]);

  return { ...(data ?? EMPTY), isLoading, mutate };
};
