/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import useSWR from "swr";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useUser, useUserPermissions } from "@/hooks/store/user";
import { whiteboardService } from "@/services/whiteboard.service";
import type { TWhiteboard } from "@/services/whiteboard.service";

/** The whiteboards that the person can see. Use it in a component wrapped in `observer`. */
export const useWhiteboards = (workspaceSlug: string) => {
  const { data: me } = useUser();
  const { allowPermissions } = useUserPermissions();
  const { data, error, mutate } = useSWR(`PLIVIX_WHITEBOARDS_${workspaceSlug}`, () =>
    whiteboardService.boards(workspaceSlug)
  );
  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE);
  return {
    boards: data,
    error: error as unknown,
    refresh: () => mutate(),
    isMine: (board: TWhiteboard) => board.created_by === me?.id,
    canDelete: (board: TWhiteboard) => isAdmin || board.created_by === me?.id,
  };
};
